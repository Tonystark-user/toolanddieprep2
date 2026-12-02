// ─────────────────────────────────────────────────────────────────────────────
// Admin layout  –  wraps all /admin/* pages with server-side admin check.
// The check is done client-side here (server components that need the token
// require additional setup); actual API calls are always protected by
// requireAdmin() in route handlers.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useEffect }  from "react";
import { useRouter }  from "next/navigation";
import { useAuth }    from "@/contexts/AuthContext";
import { NavSidebar } from "@/components/nav/NavSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace("/login?redirect=/admin");
      } else if (!isAdmin) {
        router.replace("/");
      }
    }
  }, [user, isAdmin, loading, router]);

  if (loading || !user || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-muted-foreground text-sm animate-pulse">
          {!loading && !isAdmin ? "Access denied." : "Checking permissions…"}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <NavSidebar />
      <main className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </div>
      </main>
    </div>
  );
}

