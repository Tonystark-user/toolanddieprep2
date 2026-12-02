// ─────────────────────────────────────────────────────────────────────────────
// (app) layout  –  learning shell with nav sidebar.
// Subjects and messages require sign-in (also enforced by /api/subjects and
// /api/messages); other pages remain browsable as a guest.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { NavSidebar } from "@/components/nav/NavSidebar";
import { useAuth } from "@/contexts/AuthContext";

const LOGIN_REQUIRED_PREFIXES = ["/subjects", "/messages"];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router   = useRouter();

  const requiresLogin = LOGIN_REQUIRED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  useEffect(() => {
    if (requiresLogin && !loading && !user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [requiresLogin, loading, user, pathname, router]);

  return (
    <div className="flex min-h-screen bg-background">
      <NavSidebar />
      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {requiresLogin && !user ? null : children}
        </div>
      </main>
    </div>
  );
}
