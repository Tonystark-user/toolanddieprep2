// ─────────────────────────────────────────────────────────────────────────────
// Admin authorization helpers  –  SERVER-SIDE ONLY
// Every admin API route and server action must call requireAdmin().
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { adminAuth }   from "@/lib/firebase/admin";

/** Comma-separated ADMIN_EMAILS env var, parsed once at module load. */
const ADMIN_EMAILS: Set<string> = new Set(
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export class AuthError extends Error {
  constructor(
    public readonly statusCode: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Extracts and verifies the Firebase ID token from the Authorization header.
 * Returns the decoded token on success, throws AuthError otherwise.
 *
 * Usage in API routes:
 *   const token = await verifyIdToken(request);
 */
export async function verifyIdToken(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const idToken    = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : null;

  if (!idToken) {
    throw new AuthError(401, "Missing Authorization header.");
  }

  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    throw new AuthError(401, "Invalid or expired ID token.");
  }
}

/**
 * Verifies the ID token AND checks the ADMIN_EMAILS allowlist.
 * Returns the decoded token on success, throws AuthError otherwise.
 *
 * Usage in admin API routes:
 *   const token = await requireAdmin(request);
 */
export async function requireAdmin(req: NextRequest) {
  const decoded = await verifyIdToken(req);

  if (!isAdminEmail(decoded.email ?? "", decoded.email_verified)) {
    throw new AuthError(403, "Access denied: not in admin allowlist.");
  }

  return decoded;
}

/**
 * Wraps an AuthError into the correct NextResponse JSON.
 * Usage:  return authErrorResponse(e);
 */
export function authErrorResponse(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.statusCode });
  }
  console.error("Unexpected auth error", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/**
 * Checks whether a given email is in the admin allowlist.
 * The email must be verified, otherwise anyone could register an allowlisted
 * address and be treated as an admin.
 */
export function isAdminEmail(email: string, emailVerified: boolean | undefined): boolean {
  return emailVerified === true && ADMIN_EMAILS.has(email.toLowerCase());
}

