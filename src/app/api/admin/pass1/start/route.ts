// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/pass1/start  –  Create a new pass1 job
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }      from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                      from "@/lib/rate-limit";
import { adminDb }                        from "@/lib/firebase/admin";
import { v4 as uuidv4 }                   from "uuid";
import { z }                              from "zod";

const BodySchema = z.object({
  pass0JobId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 5, windowMs: 60_000 });
  if (limited) return limited;

  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "pass0JobId required" }, { status: 400 });
  }

  // Check for existing running pass1 job
  const existing = await adminDb.collection("adminJobs")
    .where("type", "==", "pass1")
    .where("status", "in", ["pending", "running"])
    .limit(1).get();

  if (!existing.empty) {
    return NextResponse.json({ error: "A pass1 job is already running", jobId: existing.docs[0].id }, { status: 409 });
  }

  const jobId = uuidv4();
  const now   = Date.now();

  await adminDb.collection("adminJobs").doc(jobId).set({
    id:            jobId,
    type:          "pass1",
    status:        "pending",
    createdAt:     now,
    updatedAt:     now,
    totalSteps:    0,
    completedSteps: 0,
    sourceFiles:   [],
    retryCount:    0,
    // Store the pass0 job ID so the client knows what to pass to /step
    pass0JobId:    parsed.data.pass0JobId,
  });

  return NextResponse.json({ jobId });
}

