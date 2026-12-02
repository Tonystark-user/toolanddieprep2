// ─────────────────────────────────────────────────────────────────────────────
// Pass 2  –  Question generation from master outline + source excerpts
// SERVER-SIDE ONLY. Called from /api/admin/jobs/[jobId]/step (pass2 jobs).
//
// Reads:  outlines/{pass1JobId}/outline.json
//         extracted/{pass0JobId}/*.txt  (source excerpts for context)
// Writes: draftQuestions collection in Firestore
//
// Constraint: TARGET_QUESTION_COUNT total across ALL subjects.
// ─────────────────────────────────────────────────────────────────────────────
import { getTextModel, getTextModelFreeform } from "@/lib/gemini/client";
import { adminStorage, adminDb }              from "@/lib/firebase/admin";
import { withRetry }                          from "@/lib/utils";
import { DraftQuestionSchema, type DraftQuestion } from "@/lib/schemas";
import { OutlineSchema, type Outline }        from "./pass1";
import { v4 as uuidv4 }                       from "uuid";
import { z }                                  from "zod";

// ── Gemini response schema for a batch of questions ──────────────────────────

const GeminiQuestionSchema = z.object({
  question:         z.string().min(5),
  answer:           z.array(z.string()).min(1).max(8),
  keyTip:           z.string().min(1),
  formula:          z.string().nullable(),
  example:          z.string().min(5),
  difficulty:       z.enum(["Beginner", "Intermediate", "Advanced"]),
  roles:            z.array(z.enum([
    "Tool Design Engineer", "Tool & Die Engineer", "Design Engineer",
    "Manufacturing Engineer", "Production Engineer", "Quality Engineer",
    "CAD/CAM Engineer", "Mechanical Engineer",
  ])).min(1),
  subtopic:         z.string().min(1),
  sourceReferences: z.array(z.string()),
  flagged:          z.boolean().optional(), // true if Gemini flagged it for review
  flagReason:       z.string().optional(),
});

type GeminiQuestion = z.infer<typeof GeminiQuestionSchema>;
const GeminiQuestionsArraySchema = z.array(GeminiQuestionSchema);

// ── Helpers ──────────────────────────────────────────────────────────────────

async function downloadText(storagePath: string): Promise<string> {
  const bucket = adminStorage.bucket();
  const [buf]  = await bucket.file(storagePath).download();
  return buf.toString("utf-8");
}

/** Simple near-duplicate check: Jaccard similarity on word sets > 0.7 */
function isDuplicate(a: string, b: string): boolean {
  const setA = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const setB = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  const intersection = [...setA].filter((w) => setB.has(w)).length;
  const union        = new Set([...setA, ...setB]).size;
  return union > 0 && intersection / union > 0.7;
}

/** Find the best matching source excerpt for a subtopic (top-1 by keyword match). */
function findExcerpt(subtopic: string, sourceTexts: string[]): string {
  const keywords = subtopic.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  let best = "";
  let bestScore = 0;
  for (const text of sourceTexts) {
    const score = keywords.filter((kw) => text.toLowerCase().includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      // Extract a 2000-char window around the first keyword hit
      const idx = text.toLowerCase().indexOf(keywords[0] ?? "");
      best = text.slice(Math.max(0, idx - 200), idx + 1800);
    }
  }
  return best.slice(0, 2000);
}

// ── Main export ──────────────────────────────────────────────────────────────

const BATCH_SIZE          = parseInt(process.env.PASS2_BATCH_SIZE ?? "3", 10);
const TARGET_TOTAL        = parseInt(process.env.TARGET_QUESTION_COUNT ?? "40", 10);

export interface Pass2StepResult {
  done:           boolean;
  questionsAdded: number;
  batchIndex:     number;
  totalBatches:   number;
  errors:         string[];
}

/**
 * Process one batch of outline nodes through Gemini to generate questions.
 * @param jobId       pass2 job ID
 * @param pass1JobId  pass1 job ID (to find outline)
 * @param pass0JobId  pass0 job ID (to find extracted text)
 * @param batchIndex  0-based batch index
 */
export async function runPass2Step(
  jobId:      string,
  pass1JobId: string,
  pass0JobId: string,
  batchIndex: number,
): Promise<Pass2StepResult> {
  const errors: string[] = [];

  // Load outline
  const outlineText = await downloadText(`outlines/${pass1JobId}/outline.json`);
  const outline: Outline = OutlineSchema.parse(JSON.parse(outlineText));

  // Flatten outline into (subject, topic, subtopic) triples
  const triples: Array<{ subject: string; topic: string; subtopic: string }> = [];
  for (const subj of outline.subjects) {
    for (const topic of subj.topics) {
      for (const subtopic of topic.subtopics) {
        triples.push({ subject: subj.name, topic: topic.name, subtopic });
      }
    }
  }

  const totalBatches = Math.ceil(triples.length / BATCH_SIZE);
  if (batchIndex >= totalBatches) {
    return { done: true, questionsAdded: 0, batchIndex, totalBatches, errors };
  }

  // Load source texts for excerpt matching
  const bucket = adminStorage.bucket();
  const [files] = await bucket.getFiles({ prefix: `extracted/${pass0JobId}/` });
  const sourceTexts: string[] = await Promise.all(
    files.filter((f) => f.name.endsWith(".txt")).map(
      async (f) => { const [b] = await f.download(); return b.toString("utf-8"); }
    )
  );

  // Calculate how many questions per subtopic to meet TARGET_TOTAL
  const questionsPerTriple = Math.max(1, Math.floor(TARGET_TOTAL / Math.max(1, triples.length)));

  // Process this batch
  const batch = triples.slice(batchIndex * BATCH_SIZE, (batchIndex + 1) * BATCH_SIZE);

  // Load existing draft question texts for near-duplicate detection
  const existingSnap = await adminDb.collection("draftQuestions").select("question").get();
  const existingTexts = existingSnap.docs.map((d) => (d.data().question as string) ?? "");

  let totalAdded = 0;

  for (const { subject, topic, subtopic } of batch) {
    const excerpt = findExcerpt(subtopic, sourceTexts);
    const count   = questionsPerTriple;

    const prompt = `
You are a senior manufacturing engineering interview coach creating exam-quality Q&A cards.

Subject:  ${subject}
Topic:    ${topic}
Subtopic: ${subtopic}

Source material excerpt (use this for factual accuracy; do NOT invent specs):
---
${excerpt || "(No specific excerpt found – use general engineering knowledge but flag if uncertain)"}
---

Generate EXACTLY ${count} interview question(s) for this subtopic.
Mix question types: Why/How/What/Where/Calculate/Compare/Practical.
Every answer must be in short bullet points (max 8 bullets), simple English.
If the source material is insufficient for a specific fact, set flagged:true and explain in flagReason.
Do NOT invent tolerances, formulas, or specifications not supported by the source material.

Return ONLY a JSON array (no markdown fences) matching this schema:
[
  {
    "question": "string",
    "answer": ["bullet 1", "bullet 2", ...],
    "keyTip": "string – the single most important thing to remember",
    "formula": "string or null – formula with units if applicable",
    "example": "string – concrete shop-floor example",
    "difficulty": "Beginner" | "Intermediate" | "Advanced",
    "roles": ["role1", ...],
    "subtopic": "${subtopic}",
    "sourceReferences": ["filename p.N", ...],
    "flagged": false,
    "flagReason": null
  }
]
`.trim();

    let generated: GeminiQuestion[] = [];

    try {
      await withRetry(async () => {
        const model  = getTextModel();
        const result = await model.generateContent(prompt);
        const raw    = result.response.text().trim();

        const parseResult = GeminiQuestionsArraySchema.safeParse(JSON.parse(raw));
        if (!parseResult.success) {
          // Correction round
          const freeModel = getTextModelFreeform();
          const fix = await freeModel.generateContent(
            `Fix this JSON array to match the schema:\n${raw}\nErrors: ${JSON.stringify(parseResult.error.flatten())}\nReturn ONLY valid JSON array.`
          );
          const fixedRaw   = fix.response.text().trim().replace(/```json\n?|```/g, "");
          const retryResult = GeminiQuestionsArraySchema.safeParse(JSON.parse(fixedRaw));
          if (!retryResult.success) throw new Error(`Bad JSON after correction: ${JSON.stringify(retryResult.error.flatten())}`);
          generated = retryResult.data;
        } else {
          generated = parseResult.data;
        }
      }, 3, 1500);
    } catch (err: unknown) {
      errors.push(`${subject} > ${topic} > ${subtopic}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    // De-duplicate + save to Firestore
    for (const q of generated) {
      // Near-duplicate check against existing drafts
      if (existingTexts.some((t) => isDuplicate(t, q.question))) {
        continue;
      }
      existingTexts.push(q.question);

      // Build draft document
      const id: string = uuidv4();
      const now        = Date.now();

      const draft: DraftQuestion = {
        id,
        question:         q.question,
        answer:           q.answer,
        keyTip:           q.keyTip,
        formula:          q.formula ?? null,
        example:          q.example,
        difficulty:       q.difficulty,
        roles:            q.roles,
        subject,
        subjectId:        "",   // resolved during publish
        topic,
        topicId:          "",   // resolved during publish
        subtopic:         q.subtopic,
        sourceReferences: q.sourceReferences,
        diagramUrl:       null,
        diagramPrompt:    null,
        createdAt:        now,
        updatedAt:        now,
        status:           q.flagged ? "pending_review" : "pending_review",
        reviewNotes:      q.flagReason ?? undefined,
        flaggedFields:    q.flagged ? ["answer", "formula"] : undefined,
      };

      const validated = DraftQuestionSchema.safeParse(draft);
      if (!validated.success) {
        errors.push(`Validation failed for question "${q.question.slice(0, 60)}": ${JSON.stringify(validated.error.flatten())}`);
        continue;
      }

      await adminDb.collection("draftQuestions").doc(id).set(validated.data);
      totalAdded++;
    }
  }

  const isLastBatch = batchIndex + 1 >= totalBatches;
  return { done: isLastBatch, questionsAdded: totalAdded, batchIndex, totalBatches, errors };
}

