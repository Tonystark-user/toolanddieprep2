// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/publish  –  Publish approved draft questions
// 
// Flow:
// 1. Load all approved draftQuestions
// 2. Validate every field (Zod)
// 3. Resolve subject/topic IDs (create if missing)
// 4. Check for duplicates against published questions
// 5. Batch write to questions collection
// 6. Update subject/topic counts in same batch
// 7. Mark drafts as published
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }      from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                      from "@/lib/rate-limit";
import { adminDb }                        from "@/lib/firebase/admin";
import { QuestionSchema, type DraftQuestion } from "@/lib/schemas";
import { v4 as uuidv4 }                   from "uuid";
import { FieldValue }                     from "firebase-admin/firestore";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 3, windowMs: 60_000 });
  if (limited) return limited;
  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  // Load approved drafts
  const draftsSnap = await adminDb.collection("draftQuestions")
    .where("status", "==", "approved")
    .get();

  if (draftsSnap.empty) {
    return NextResponse.json({ error: "No approved drafts to publish" }, { status: 400 });
  }

  const drafts = draftsSnap.docs.map((d) => d.data() as DraftQuestion);
  const errors: string[] = [];
  const published: string[] = [];

  // Build subject/topic lookup (name → id)
  const subjectMap  = new Map<string, string>(); // name.lower → id
  const topicMap    = new Map<string, string>(); // "subjectId::topicName.lower" → id

  // Load existing subjects + topics
  const [existingSubjectsSnap, existingTopicsSnap] = await Promise.all([
    adminDb.collection("subjects").get(),
    adminDb.collection("topics").get(),
  ]);

  for (const doc of existingSubjectsSnap.docs) {
    const d = doc.data();
    subjectMap.set((d.name as string).toLowerCase(), doc.id);
  }
  for (const doc of existingTopicsSnap.docs) {
    const d = doc.data();
    topicMap.set(`${d.subjectId}::${(d.name as string).toLowerCase()}`, doc.id);
  }

  // Load existing published question texts for near-dup check
  const existingQSnap = await adminDb.collection("questions").select("question").get();
  const publishedTexts = existingQSnap.docs.map((d) => (d.data().question as string).toLowerCase());

  const batch = adminDb.batch();
  const now   = Date.now();

  // Collect count deltas
  const subjectCountDeltas = new Map<string, number>(); // subjectId → delta
  const topicCountDeltas   = new Map<string, number>(); // topicId → delta
  const topicSubtopicAdd   = new Map<string, Set<string>>(); // topicId → subtopics

  for (const draft of drafts) {
    // Validate
    const prePublish = {
      ...draft,
      publishedAt: now,
      status:      undefined,
      reviewNotes: undefined,
      flaggedFields: undefined,
    };

    // Resolve subjectId
    const subjectKey = draft.subject.toLowerCase();
    let subjectId = subjectMap.get(subjectKey);
    if (!subjectId) {
      subjectId = uuidv4();
      subjectMap.set(subjectKey, subjectId);
      const subjectRef = adminDb.collection("subjects").doc(subjectId);
      batch.set(subjectRef, {
        id:            subjectId,
        name:          draft.subject,
        description:   "",
        topicCount:    0,
        questionCount: 0,
        createdAt:     now,
        updatedAt:     now,
      });
    }

    // Resolve topicId
    const topicKey = `${subjectId}::${draft.topic.toLowerCase()}`;
    let topicId = topicMap.get(topicKey);
    if (!topicId) {
      topicId = uuidv4();
      topicMap.set(topicKey, topicId);
      const topicRef = adminDb.collection("topics").doc(topicId);
      batch.set(topicRef, {
        id:            topicId,
        subjectId,
        name:          draft.topic,
        subtopics:     [draft.subtopic],
        questionCount: 0,
        createdAt:     now,
        updatedAt:     now,
      });
    }

    // Near-duplicate check
    const qLower = draft.question.toLowerCase();
    const isDup  = publishedTexts.some((t) => {
      const setA = new Set(qLower.split(/\W+/));
      const setB = new Set(t.split(/\W+/));
      const inter = [...setA].filter((w) => setB.has(w)).length;
      const union = new Set([...setA, ...setB]).size;
      return union > 0 && inter / union > 0.75;
    });
    if (isDup) {
      errors.push(`Skipped near-duplicate: "${draft.question.slice(0, 60)}…"`);
      continue;
    }
    publishedTexts.push(qLower);

    // Check for missing image URL if diagramPrompt set
    if (draft.diagramPrompt && !draft.diagramUrl) {
      errors.push(`Warning: "${draft.question.slice(0, 50)}…" has a diagram prompt but no approved image URL.`);
    }

    // Build published question
    const qId = draft.id ?? uuidv4();
    const question = {
      ...prePublish,
      id:          qId,
      subjectId,
      topicId,
      updatedAt:   now,
      publishedAt: now,
    };

    const validation = QuestionSchema.safeParse(question);
    if (!validation.success) {
      errors.push(`Validation failed for "${draft.question.slice(0, 60)}": ${JSON.stringify(validation.error.flatten())}`);
      continue;
    }

    batch.set(adminDb.collection("questions").doc(qId), validation.data);
    published.push(qId);

    // Track count deltas
    subjectCountDeltas.set(subjectId, (subjectCountDeltas.get(subjectId) ?? 0) + 1);
    topicCountDeltas.set(topicId,     (topicCountDeltas.get(topicId) ?? 0) + 1);

    if (!topicSubtopicAdd.has(topicId)) topicSubtopicAdd.set(topicId, new Set());
    topicSubtopicAdd.get(topicId)!.add(draft.subtopic);

    // Mark draft as published
    batch.update(adminDb.collection("draftQuestions").doc(draft.id), {
      status:      "approved",
      publishedAt: now,
      updatedAt:   now,
    });
  }

  // Apply count deltas to subjects
  for (const [subjectId, delta] of subjectCountDeltas) {
    batch.update(adminDb.collection("subjects").doc(subjectId), {
      questionCount: FieldValue.increment(delta),
      updatedAt:     now,
    });
  }

  // Apply count deltas + subtopics to topics
  for (const [topicId, delta] of topicCountDeltas) {
    const subtopics = [...(topicSubtopicAdd.get(topicId) ?? [])];
    batch.update(adminDb.collection("topics").doc(topicId), {
      questionCount: FieldValue.increment(delta),
      subtopics:     FieldValue.arrayUnion(...subtopics),
      updatedAt:     now,
    });
  }

  // Also update subject topicCount
  const subjectTopicDeltas = new Map<string, Set<string>>();
  for (const [topicKey, topicId] of topicMap) {
    const [sId] = topicKey.split("::");
    if (!subjectTopicDeltas.has(sId)) subjectTopicDeltas.set(sId, new Set());
    subjectTopicDeltas.get(sId)!.add(topicId);
  }
  for (const [subjectId, topicSet] of subjectTopicDeltas) {
    batch.update(adminDb.collection("subjects").doc(subjectId), {
      topicCount: topicSet.size,
      updatedAt:  now,
    });
  }

  await batch.commit();

  return NextResponse.json({
    ok:        true,
    published: published.length,
    skipped:   drafts.length - published.length,
    errors,
  });
}

