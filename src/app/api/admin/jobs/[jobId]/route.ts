// GET /api/admin/jobs/[jobId]
// Returns a single adminJob document.
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                       from "@/lib/rate-limit";
import { getJob }                          from "@/lib/pipeline/job-queue";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const limited = rateLimit(req, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { jobId } = await params;

  try {
    const job = await getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    return NextResponse.json({ job });
  } catch (err) {
    console.error("[jobs/[jobId]] GET error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
