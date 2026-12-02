"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Maximize2, Minimize2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { WebpageRenderer } from "@/components/subjects/WebpageRenderer";
import { authFetch } from "@/lib/firebase/auth-fetch";
import type { Subject } from "@/lib/schemas";

export default function SubjectDetailPage() {
  const params    = useParams<{ subjectId: string }>();
  const subjectId = params.subjectId;

  const [subject,    setSubject]    = useState<Subject | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await authFetch("/api/subjects");
        if (!res.ok) throw new Error("Failed to load subjects");
        const data = await res.json() as { subjects: Subject[] };
        const found = (data.subjects ?? []).find((s) => s.id === subjectId) ?? null;
        setSubject(found);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [subjectId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[75vh] w-full rounded-xl" />
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        Subject not found.{" "}
        <Link href="/subjects" className="text-primary hover:underline">Back to subjects</Link>
      </div>
    );
  }

  return (
    <div className={fullscreen ? "fixed inset-0 z-50 bg-background flex flex-col p-3 gap-2" : "space-y-4"}>
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/subjects" className="hover:text-foreground transition-colors">Subjects</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground font-medium">{subject.name}</span>
        </nav>

        {subject.htmlContent && (
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-secondary transition"
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {fullscreen ? "Exit Fullscreen" : "Fullscreen"}
          </button>
        )}
      </div>

      {/* Render Uploaded HTML */}
      {subject.htmlContent ? (
        <iframe
          srcDoc={subject.htmlContent}
          title={subject.name}
          sandbox="allow-scripts"
          className={
            fullscreen
              ? "flex-1 w-full rounded-xl border border-border bg-background"
              : "w-full h-[calc(100vh-9rem)] min-h-[680px] rounded-xl border border-border bg-background"
          }
        />
      ) : subject.sections && subject.sections.length > 0 ? (
        <WebpageRenderer sections={subject.sections} />
      ) : (
        <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
          No HTML content uploaded for {subject.name} yet.
        </div>
      )}
    </div>
  );
}
