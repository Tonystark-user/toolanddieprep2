// ─────────────────────────────────────────────────────────────────────────────
// Rate-limiter  –  SERVER-SIDE ONLY
// In-memory sliding-window limiter per IP.  Replace with Redis (Upstash)
// for multi-instance deployments; works fine on Vercel Functions as a
// first-line defence against abuse.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";

interface Window {
  count:     number;
  resetAt:   number; // epoch ms
}

const store = new Map<string, Window>();

export interface RateLimitOptions {
  /** Max requests in the window */
  limit: number;
  /** Window size in milliseconds */
  windowMs: number;
}

/**
 * Returns null when the request is allowed; a 429 NextResponse when rate-limited.
 *
 * Usage in API route:
 *   const limited = rateLimit(request, { limit: 20, windowMs: 60_000 });
 *   if (limited) return limited;
 */
export function rateLimit(
  req: NextRequest,
  { limit = 30, windowMs = 60_000 }: Partial<RateLimitOptions> = {},
): NextResponse | null {
  const ip  = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const now = Date.now();

  let win = store.get(ip);
  if (!win || now >= win.resetAt) {
    win = { count: 0, resetAt: now + windowMs };
    store.set(ip, win);
  }

  win.count++;

  if (win.count > limit) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((win.resetAt - now) / 1000)) },
      },
    );
  }

  return null;
}

