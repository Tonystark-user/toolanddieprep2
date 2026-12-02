// ─────────────────────────────────────────────────────────────────────────────
// Pass 1  –  Gemini outline extraction
// SERVER-SIDE ONLY. Called from /api/admin/jobs/[jobId]/step (pass1 jobs).
//
// Input : cleaned text blobs from Pass 0 (extracted/{jobId}/*.txt in Storage)
// Output: master outline saved to Firestore adminJobs[jobId].outputRef
//         (a Storage path: outlines/{jobId}/outline.json)
//
// Schema of outline.json:
// { subjects: Array<{ name, topics: Array<{ name, subtopics: string[] }> }> }
// ─────────────────────────────────────────────────────────────────────────────
import { getTextModel, getTextModelFreeform } from "@/lib/gemini/client";
import { adminStorage }                       from "@/lib/firebase/admin";
import { withRetry }                          from "@/lib/utils";
import { z }                                  from "zod";

// ── Outline schema (Zod) ─────────────────────────────────────────────────────

const SubtopicSchema  = z.string().min(1);
const TopicNodeSchema = z.object({
  name:      z.string().min(1),
  subtopics: z.array(SubtopicSchema).min(1),
});
const SubjectNodeSchema = z.object({
  name:   z.string().min(1),
  topics: z.array(TopicNodeSchema).min(1),
});
export const OutlineSchema = z.object({
  subjects: z.array(SubjectNodeSchema).min(1),
});
export type Outline = z.infer<typeof OutlineSchema>;

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Download a text file from Storage and return as string. */
async function downloadText(storagePath: string): Promise<string> {
  const bucket = adminStorage.bucket();
  const file   = bucket.file(storagePath);
  const [buf]  = await file.download();
  return buf.toString("utf-8");
}

/** Upload JSON to Storage. */
async function uploadJson(storagePath: string, data: unknown): Promise<void> {
  const bucket  = adminStorage.bucket();
  const file    = bucket.file(storagePath);
  const content = JSON.stringify(data, null, 2);
  await file.save(content, { contentType: "application/json", resumable: false });
}

/** Merge two outlines, deduplicating subjects/topics/subtopics (case-insensitive). */
export function mergeOutlines(a: Outline, b: Outline): Outline {
  const subjectMap = new Map<string, Map<string, Set<string>>>();

  for (const outline of [a, b]) {
    for (const subject of outline.subjects) {
      const key = subject.name.trim().toLowerCase();
      if (!subjectMap.has(key)) {
        subjectMap.set(key, new Map());
      }
      const topicMap = subjectMap.get(key)!;
      for (const topic of subject.topics) {
        const tKey = topic.name.trim().toLowerCase();
        if (!topicMap.has(tKey)) {
          topicMap.set(tKey, new Set());
        }
        const subtopicSet = topicMap.get(tKey)!;
        for (const st of topic.subtopics) {
          subtopicSet.add(st.trim());
        }
      }
    }
  }

  const subjects: Outline["subjects"] = [];
  for (const [, topicMap] of subjectMap) {
    // Find canonical name (first seen)
    const canonicalSubject = [...subjectMap.entries()]
      .find(([k]) => topicMap === subjectMap.get(k))?.[0] ?? "";
    const topics: Outline["subjects"][0]["topics"] = [];
    for (const [, subtopicSet] of topicMap) {
      const canonicalTopic = [...topicMap.entries()]
        .find(([, s]) => s === subtopicSet)?.[0] ?? "";
      topics.push({
        name:      canonicalTopic,
        subtopics: [...subtopicSet],
      });
    }
    subjects.push({ name: canonicalSubject, topics });
  }

  return { subjects };
}

// ── Main export ──────────────────────────────────────────────────────────────

const BATCH_SIZE = parseInt(process.env.PASS1_BATCH_SIZE ?? "5", 10);

export interface Pass1StepResult {
  done:          boolean;
  mergedOutline: Outline | null;
  batchIndex:    number;
  totalBatches:  number;
  error?:        string;
}

/**
 * Process one batch of extracted text files through Gemini.
 * @param jobId       The pass1 adminJobs doc ID.
 * @param pass0JobId  The pass0 job whose extracted files we read.
 * @param batchIndex  Which batch to process (0-based).
 */
export async function runPass1Step(
  jobId:      string,
  pass0JobId: string,
  batchIndex: number,
): Promise<Pass1StepResult> {
  const bucket = adminStorage.bucket();

  // List extracted text files from pass0
  const prefix = `extracted/${pass0JobId}/`;
  const [allFiles] = await bucket.getFiles({ prefix });
  const txtFiles = allFiles.filter((f) => f.name.endsWith(".txt"));

  const totalBatches = Math.ceil(txtFiles.length / BATCH_SIZE);
  const done         = batchIndex >= totalBatches;
  if (done) {
    return { done: true, mergedOutline: null, batchIndex, totalBatches };
  }

  // Download this batch of files
  const batch = txtFiles.slice(batchIndex * BATCH_SIZE, (batchIndex + 1) * BATCH_SIZE);
  const texts: string[] = await Promise.all(
    batch.map((f) => downloadText(f.name))
  );

  const combinedText = texts.join("\n\n---\n\n").slice(0, 60_000); // token guard

  const prompt = `
You are an expert curriculum analyst for manufacturing engineering education.
Analyse the following educational text and extract a structured outline of:
  Subject → Topic → Subtopics

Rules:
- Extract ONLY subjects that genuinely appear in the text.
- Do NOT invent or assume subjects not mentioned.
- Merge near-duplicate topics (e.g. "Press Tools" and "Press Tool Design" → one topic).
- Subtopics must be specific, not generic (e.g. "Blanking Die Clearance" not "Die Design").
- Return ONLY valid JSON matching this schema, no markdown fences:
{
  "subjects": [
    {
      "name": "string",
      "topics": [
        {
          "name": "string",
          "subtopics": ["string", ...]
        }
      ]
    }
  ]
}

TEXT:
${combinedText}
`.trim();

  const model = getTextModel();

  let parsed: Outline | null = null;

  await withRetry(async () => {
    const result = await model.generateContent(prompt);
    const raw    = result.response.text().trim();

    const zodResult = OutlineSchema.safeParse(JSON.parse(raw));
    if (!zodResult.success) {
      // Correction round
      const freeModel  = getTextModelFreeform();
      const fixPrompt  = `The following JSON is invalid. Fix it to match the schema and return ONLY the corrected JSON:\n${raw}\nErrors: ${JSON.stringify(zodResult.error.flatten())}`;
      const fixResult  = await freeModel.generateContent(fixPrompt);
      const fixedRaw   = fixResult.response.text().trim();
      const fixedClean = fixedRaw.replace(/```json\n?|```/g, "").trim();
      const retryParse = OutlineSchema.safeParse(JSON.parse(fixedClean));
      if (!retryParse.success) {
        throw new Error(`Invalid outline JSON after correction: ${JSON.stringify(retryParse.error.flatten())}`);
      }
      parsed = retryParse.data;
    } else {
      parsed = zodResult.data;
    }
  }, 3, 1000);

  if (!parsed) throw new Error("Gemini returned no valid outline");

  // Load existing merged outline (if any) and merge
  const outlinePath = `outlines/${jobId}/outline.json`;
  let merged: Outline = parsed;
  try {
    const existing = await downloadText(outlinePath);
    const existingParsed = OutlineSchema.parse(JSON.parse(existing));
    merged = mergeOutlines(existingParsed, parsed);
  } catch {
    // First batch – no existing outline yet
  }

  await uploadJson(outlinePath, merged);

  const isLastBatch = batchIndex + 1 >= totalBatches;
  return {
    done:          isLastBatch,
    mergedOutline: merged,
    batchIndex,
    totalBatches,
  };
}

