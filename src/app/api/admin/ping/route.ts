// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/ping  –  Minimal smoke-test route for admin auth.
// Returns 200 { ok: true, uid, email } for valid admin tokens,
// 401/403 for everything else.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }              from "next/server";
import { requireAdmin, authErrorResponse }        from "@/lib/auth/admin-guard";
import { rateLimit }                              from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const token = await requireAdmin(req);
    return NextResponse.json({ ok: true, uid: token.uid, email: token.email });
  } catch (e) {
    return authErrorResponse(e);
  }
}

