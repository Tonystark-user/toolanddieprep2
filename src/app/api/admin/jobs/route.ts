// GET /api/admin/jobs
// Returns the last 20 adminJobs ordered by createdAt desc.
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                       from "@/lib/rate-limit";
import { adminDb }                         from "@/lib/firebase/admin";
import { AdminJob }                        from "@/lib/schemas";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const snap = await adminDb
      .collection("adminJobs")
      .orderBy("createdAt", "desc")
      .limit(20)
      .get();

    const jobs: AdminJob[] = snap.docs.map((d) => d.data() as AdminJob);
    return NextResponse.json({ jobs });
  } catch (err) {
    console.error("[jobs] list error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
