// ─────────────────────────────────────────────────────────────────────────────
// Server-side admin-route protection middleware
// Runs on every /admin/* route and /api/admin/* route.
// If the user is not authenticated + admin, redirect to /login (pages)
// or return 401/403 (API).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // API admin routes → let the route handler do full token verification.
  // Middleware can't import firebase-admin (Edge runtime restrictions), so we
  // only do a lightweight "is there an Authorization header?" check here.
  if (pathname.startsWith("/api/admin")) {
    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Full verification happens inside the route handler via requireAdmin().
    return NextResponse.next();
  }

  // Admin UI pages → redirect to /login; actual page content is protected
  // by server components that call requireAdmin() after hydration.
  // We rely on a session cookie set after login for the UI redirect.
  if (pathname.startsWith("/admin")) {
    // The session cookie name matches what we set in /api/auth/session.
    const session = req.cookies.get("__session")?.value;
    if (!session) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};

