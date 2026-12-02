// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/jobs/[jobId]/step  –  UNIFIED chunked execution engine
// Handles pass0, pass1, AND pass2 job types.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }     from "next/server";
import { FieldValue }                    from "firebase-admin/firestore";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                     from "@/lib/rate-limit";
import { adminDb, adminStorage }         from "@/lib/firebase/admin";
import { getJob, failJob, completeJob }  from "@/lib/pipeline/job-queue";
import { extractText, type FileExtractionResult } from "@/lib/pipeline/pass0";
import { runPass1Step }                  from "@/lib/pipeline/pass1";
import { runPass2Step }                  from "@/lib/pipeline/pass2";
import { withRetry }                     from "@/lib/utils";
import type { AdminJob }                 from "@/lib/schemas";
import { z }                             from "zod";

const MAX_JOB_STEP_SECONDS = parseInt(process.env.MAX_JOB_STEP_SECONDS ?? "50", 10);

const BodySchema = z.object({
  batchIndex: z.number().int().nonnegative().optional(),
  pass0JobId: z.string().optional(),
  pass1JobId: z.string().optional(),
}).optional();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const stepStart = Date.now();

  const limited = rateLimit(req, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { jobId } = await params;

  // Parse optional body (pass1/pass2 send params; pass0 may send nothing)
  let body: z.infer<typeof BodySchema> = {};
  try {
    const raw = await req.json();
    const parsed = BodySchema.safeParse(raw);
    if (parsed.success) body = parsed.data;
  } catch {
    // No body is fine for pass0
  }

  // ── 1. Load job ─────────────────────────────────────────────────────────────
  let job: AdminJob | null;
  try {
    job = await getJob(jobId);
  } catch (err) {
    console.error("[step] getJob error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (job.status === "failed" || job.status === "completed") {
    return NextResponse.json(
      { error: `Job is already ${job.status}` },
      { status: 400 },
    );
  }

  // ── Route by job type ───────────────────────────────────────────────────────

  if (job.type === "pass0") {
    return handlePass0Step(jobId, job, stepStart);
  }

  if (job.type === "pass1") {
    return handlePass1Step(jobId, body);
  }

  if (job.type === "pass2") {
    return handlePass2Step(jobId, body);
  }

  return NextResponse.json({ error: `Unknown job type: ${job.type}` }, { status: 400 });
}


// ═══════════════════════════════════════════════════════════════════════════════
// PASS 0 – text extraction (one file per step)
// ═══════════════════════════════════════════════════════════════════════════════

async function handlePass0Step(jobId: string, job: AdminJob, stepStart: number) {
  const sourceFiles = job.sourceFiles ?? [];
  const fileResults = job.fileResults ?? [];

  // Set status to "running" if still pending
  if (job.status === "pending") {
    try {
      await adminDb.collection("adminJobs").doc(jobId).update({
        status:    "running",
        startedAt: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      console.error("[step] start job error", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  }

  // Find the next unprocessed file
  const processedPaths = new Set(fileResults.map((r) => r.path));
  const nextPath = sourceFiles.find((p) => !processedPaths.has(p));

  if (!nextPath) {
    await completeJob(jobId).catch((e) => console.error("[step] completeJob error", e));
    return NextResponse.json({ done: true, jobId });
  }

  // Download file from Storage
  let buffer: Buffer;
  try {
    buffer = await withRetry(async () => {
      const bucket  = adminStorage.bucket();
      const fileRef = bucket.file(nextPath);
      const [data]  = await fileRef.download();
      return data as Buffer;
    });
  } catch (err) {
    const errMsg = `Failed to download file: ${err instanceof Error ? err.message : String(err)}`;
    console.error("[step] download error", errMsg);
    await failJob(jobId, errMsg).catch(() => null);
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }

  // Check deadline
  if ((Date.now() - stepStart) / 1000 > MAX_JOB_STEP_SECONDS * 0.9) {
    return NextResponse.json({ error: "Step time limit approaching, retry" }, { status: 503 });
  }

  // Extract text
  const existingSha256s = new Set(
    fileResults.map((r) => r.sha256).filter(Boolean) as string[],
  );
  const filename = nextPath.split("/").pop() ?? nextPath;

  let result: FileExtractionResult;
  try {
    result = await extractText(buffer, filename, existingSha256s);
    result.path = nextPath;
  } catch (err) {
    const errMsg = `extractText threw: ${err instanceof Error ? err.message : String(err)}`;
    console.error("[step] extractText error", errMsg);
    result = { path: nextPath, status: "corrupted", reason: errMsg, filename };
  }

  // Save cleaned text to Storage
  if (result.status === "ok" && result.text) {
    const outputPath = `extracted/${jobId}/${filename}.txt`;
    try {
      await withRetry(async () => {
        const bucket  = adminStorage.bucket();
        const outFile = bucket.file(outputPath);
        await outFile.save(result.text!, { contentType: "text/plain; charset=utf-8" });
      });
    } catch (err) {
      console.error("[step] save extracted text error", err);
    }
  }

  // Update Firestore
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { text: _text, ...resultForDb } = result;
  const newCompletedSteps = fileResults.length + 1;
  const allDone = newCompletedSteps >= sourceFiles.length;

  try {
    await adminDb.collection("adminJobs").doc(jobId).update({
      fileResults:    FieldValue.arrayUnion(resultForDb),
      completedSteps: newCompletedSteps,
      currentStep:    `Processing ${filename} (${newCompletedSteps}/${sourceFiles.length})`,
      updatedAt:      FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error("[step] update fileResults error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  if (allDone) {
    try { await completeJob(jobId); } catch (err) { console.error("[step] completeJob error", err); }
  }

  return NextResponse.json({ done: allDone, result: resultForDb, jobId });
}


// ═══════════════════════════════════════════════════════════════════════════════
// PASS 1 – outline extraction via Gemini (one batch per step)
// ═══════════════════════════════════════════════════════════════════════════════

async function handlePass1Step(
  jobId: string,
  body: { batchIndex?: number; pass0JobId?: string } | undefined,
) {
  if (!body?.pass0JobId) {
    return NextResponse.json({ error: "pass0JobId is required for pass1 steps" }, { status: 400 });
  }

  const batchIndex = body.batchIndex ?? 0;
  const now = Date.now();

  try {
    await adminDb.collection("adminJobs").doc(jobId).update({
      status: "running", startedAt: now, updatedAt: now,
      currentStep: `Processing batch ${batchIndex + 1}`,
    });

    const result = await runPass1Step(jobId, body.pass0JobId, batchIndex);

    await adminDb.collection("adminJobs").doc(jobId).update({
      completedSteps: result.batchIndex + 1,
      totalSteps:     result.totalBatches,
      updatedAt:      Date.now(),
      currentStep:    result.done ? "Complete" : `Batch ${result.batchIndex + 1} of ${result.totalBatches}`,
      ...(result.done ? { status: "completed", completedAt: Date.now() } : {}),
    });

    return NextResponse.json({ ...result, jobId });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error(`[JobStep pass1 ${jobId}]`, err);
    await adminDb.collection("adminJobs").doc(jobId).update({
      status: "failed", error: msg, updatedAt: Date.now(),
    }).catch(() => {});
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}


// ═══════════════════════════════════════════════════════════════════════════════
// PASS 2 – question generation via Gemini (one batch per step)
// ═══════════════════════════════════════════════════════════════════════════════

async function handlePass2Step(
  jobId: string,
  body: { batchIndex?: number; pass0JobId?: string; pass1JobId?: string } | undefined,
) {
  if (!body?.pass1JobId || !body?.pass0JobId) {
    return NextResponse.json({ error: "pass1JobId and pass0JobId are required for pass2 steps" }, { status: 400 });
  }

  const batchIndex = body.batchIndex ?? 0;
  const now = Date.now();

  try {
    await adminDb.collection("adminJobs").doc(jobId).update({
      status: "running", startedAt: now, updatedAt: now,
      currentStep: `Generating questions batch ${batchIndex + 1}`,
    });

    const result = await runPass2Step(jobId, body.pass1JobId, body.pass0JobId, batchIndex);

    await adminDb.collection("adminJobs").doc(jobId).update({
      completedSteps: result.batchIndex + 1,
      totalSteps:     result.totalBatches,
      updatedAt:      Date.now(),
      currentStep:    result.done ? "Complete" : `Batch ${result.batchIndex + 1} of ${result.totalBatches}`,
      ...(result.done ? { status: "completed", completedAt: Date.now() } : {}),
    });

    return NextResponse.json({ ...result, jobId });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error(`[JobStep pass2 ${jobId}]`, err);
    await adminDb.collection("adminJobs").doc(jobId).update({
      status: "failed", error: msg, updatedAt: Date.now(),
    }).catch(() => {});
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
