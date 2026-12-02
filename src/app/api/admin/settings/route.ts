// GET /api/admin/settings
// Returns non-secret environment configuration values.
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                       from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  return NextResponse.json({
    GEMINI_TEXT_MODEL:    process.env.GEMINI_TEXT_MODEL    ?? "(not set)",
    GEMINI_IMAGE_MODEL:   process.env.GEMINI_IMAGE_MODEL   ?? "(not set)",
    TARGET_QUESTION_COUNT: process.env.TARGET_QUESTION_COUNT ?? "(not set)",
    PASS1_BATCH_SIZE:     process.env.PASS1_BATCH_SIZE     ?? "(not set)",
    PASS2_BATCH_SIZE:     process.env.PASS2_BATCH_SIZE     ?? "(not set)",
  });
}
