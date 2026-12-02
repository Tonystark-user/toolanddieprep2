// POST /api/admin/upload
// Accepts a list of Firebase Storage paths (files already uploaded by the client),
// creates a pass0 job in Firestore, returns { jobId }.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                       from "@/lib/rate-limit";
import { createJob, getActiveJob }         from "@/lib/pipeline/job-queue";

const BodySchema = z.object({
  files: z
    .array(
      z.object({
        storagePath: z.string().min(1),
        name:        z.string().min(1),
        size:        z.number().int().nonnegative(),
      }),
    )
    .min(1, "At least one file is required"),
});

export async function POST(req: NextRequest) {
  // Rate-limit
  const limited = rateLimit(req, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  // Admin auth
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  // Parse body
  let body: z.infer<typeof BodySchema>;
  try {
    const raw = await req.json();
    body = BodySchema.parse(raw);
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body", detail: String(err) },
      { status: 400 },
    );
  }

  // Prevent duplicate running jobs
  try {
    const active = await getActiveJob("pass0");
    if (active?.status === "running") {
      return NextResponse.json(
        { error: "A pass0 job is already running. Wait for it to complete." },
        { status: 409 },
      );
    }
  } catch (err) {
    console.error("[upload] getActiveJob error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }

  // Create the job
  let jobId: string;
  try {
    const storagePaths = body.files.map((f) => f.storagePath);
    jobId = await createJob("pass0", storagePaths);
  } catch (err) {
    console.error("[upload] createJob error", err);
    return NextResponse.json({ error: "Failed to create job" }, { status: 500 });
  }

  return NextResponse.json({ jobId }, { status: 201 });
}
