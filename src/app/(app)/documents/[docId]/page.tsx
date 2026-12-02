"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileText, Search, AlertTriangle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudyDocument } from "@/lib/schemas";

export default function DocumentViewerPage() {
  const params = useParams<{ docId: string }>();
  const docId = params?.docId;

  const [doc, setDoc] = useState<StudyDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activePage, setActivePage] = useState<number | "all">("all");

  useEffect(() => {
    if (!docId) return;
    async function load() {
      try {
        const res = await fetch(`/api/documents/${docId}`);
        if (!res.ok) {
          throw new Error(res.status === 404 ? "Document not found." : "Could not load document.");
        }
        const data = await res.json();
        setDoc(data.document);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error loading document");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [docId]);

  const visiblePages = useMemo(() => {
    if (!doc) return [];
    const q = searchTerm.trim().toLowerCase();
    return doc.pages.filter((p) => {
      if (activePage !== "all" && p.pageNumber !== activePage) return false;
      if (q && !p.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [doc, searchTerm, activePage]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link
          href="/documents"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Back to Study Materials
        </Link>
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive">
          {error ?? "Document not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <Link
          href="/documents"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Back to Study Materials
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">{doc.title}</h1>
              <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground mt-1">
                <span className="px-2 py-0.5 rounded-full bg-secondary">{doc.category}</span>
                <span>{doc.filename}</span>
                <span>·</span>
                <span>{doc.pageCount} {doc.pageCount === 1 ? "page" : "pages"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {doc.truncated && (
        <div className="flex items-center gap-2 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs text-yellow-300">
          <AlertTriangle size={14} className="shrink-0" />
          <span>This large PDF was truncated after {doc.pages.length} pages to fit storage limits.</span>
        </div>
      )}

      {/* Search & Page Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Find text inside this document…"
            className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        {doc.pages.length > 1 && (
          <select
            value={activePage === "all" ? "all" : String(activePage)}
            onChange={(e) =>
              setActivePage(e.target.value === "all" ? "all" : Number(e.target.value))
            }
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Pages ({doc.pages.length})</option>
            {doc.pages.map((p) => (
              <option key={p.pageNumber} value={p.pageNumber}>
                Page {p.pageNumber}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Extracted Pages */}
      {visiblePages.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No matching pages found for &ldquo;{searchTerm}&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePages.map((page) => (
            <article
              key={page.pageNumber}
              className="rounded-xl border border-border bg-card p-6 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Page {page.pageNumber}
                </span>
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/95 font-sans">
                {page.text}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
