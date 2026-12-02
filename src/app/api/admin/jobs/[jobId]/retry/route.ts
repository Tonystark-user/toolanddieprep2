// POST /api/admin/jobs/[jobId]/retry
// Resets a "failed" job back to "pending".
// Clears the error field and removes failed file results so they are reprocessed.
import { NextRequest, NextResponse } from "next/server";
import { FieldValue }                from "firebase-admin/firestore";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                       from "@/lib/rate-limit";
import { adminDb }                         from "@/lib/firebase/admin";
import { getJob }                          from "@/lib/pipeline/job-queue";
import { AdminJob }                        from "@/lib/schemas";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const limited = rateLimit(req, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { jobId } = await params;

  let job: AdminJob | null;
  try {
    job = await getJob(jobId);
  } catch (err) {
    console.error("[retry] getJob error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (job.status !== "failed") {
    return NextResponse.json(
      { error: `Job is not in failed state (current: ${job.status})` },
      { status: 400 },
    );
  }

  // Keep successful results, drop failed/corrupted ones so they are reprocessed
  const keepResults = (job.fileResults ?? []).filter(
    (r) => r.status === "ok" || r.status === "duplicate" || r.status === "skipped",
  );

  try {
    await adminDb.collection("adminJobs").doc(jobId).update({
      status:         "pending",
      error:          FieldValue.delete(),
      fileResults:    keepResults,
      completedSteps: keepResults.length,
      retryCount:     FieldValue.increment(1),
      lastRetryAt:    Date.now(),
      updatedAt:      FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error("[retry] update error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  return NextResponse.json({ success: true, jobId });
}
