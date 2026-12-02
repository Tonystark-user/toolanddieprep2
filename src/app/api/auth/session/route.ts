// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/session
// Called from the client after Firebase login to set a __session cookie
// that the middleware can inspect without touching firebase-admin.
// The cookie stores only the raw ID token (httpOnly, secure, SameSite=Strict).
// Real authorisation is always done server-side by verifyIdToken / requireAdmin.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

const BodySchema = z.object({ idToken: z.string().min(1) });

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "idToken is required" }, { status: 400 });
  }

  // Verify the token before trusting it
  const { adminAuth } = await import("@/lib/firebase/admin");
  try {
    await adminAuth.verifyIdToken(parsed.data.idToken);
  } catch {
    return NextResponse.json({ error: "Invalid ID token" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("__session", parsed.data.idToken, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === "production",
    sameSite: "strict",
    path:     "/",
    maxAge:   60 * 60, // 1 h (Firebase ID tokens expire in 1 h)
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("__session");
  return response;
}

