// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me
// Returns the current user's profile + admin flag.
// Used by client components that need to know if the user is an admin
// without re-downloading the full token.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, isAdminEmail, AuthError } from "@/lib/auth/admin-guard";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  let decoded;
  try {
    decoded = await verifyIdToken(req);
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ error: e.message }, { status: e.statusCode });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }

  const admin = isAdminEmail(decoded.email ?? "", decoded.email_verified);

  // Stamp both the custom claim (used by Firestore/Storage security rules)
  // and the user doc flag (used as a UI hint).
  if (admin) {
    if (decoded.admin !== true) {
      await adminAuth.setCustomUserClaims(decoded.uid, { admin: true });
    }
    await adminDb.collection("users").doc(decoded.uid).set(
      { isAdmin: true },
      { merge: true },
    );
  }

  const snap = await adminDb.collection("users").doc(decoded.uid).get();

  return NextResponse.json({
    uid:     decoded.uid,
    email:   decoded.email,
    isAdmin: admin,
    profile: snap.exists ? snap.data() : null,
  });
}

