// ─────────────────────────────────────────────────────────────────────────────
// /admin/subjects  –  Create subjects & upload/update HTML file per subject
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import toast from "react-hot-toast";
import {
  BookOpen,
  FolderPlus,
  Loader2,
  FileCode2,
  Trash2,
  ExternalLink,
  RefreshCw,
  Upload,
} from "lucide-react";
import type { Subject } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

export default function AdminSubjectsPage() {
  const { getIdToken } = useAuth();
  const router = useRouter();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  // Create new subject form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/subjects");
      if (res.ok) {
        const data = await res.json();
        setSubjects(data.subjects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Please enter a subject name.");
      return;
    }

    setCreating(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/admin/subjects", {
        method:  "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:  `Bearer ${token}`,
        },
        body: JSON.stringify({
          name:        trimmed,
          description: description.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to create subject");

      const created: Subject = data.subject;
      toast.success(`Subject "${created.name}" created! Upload its HTML file now.`);
      setName("");
      setDescription("");
      router.push(`/admin/subjects/${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create subject");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(subject: Subject) {
    if (!confirm(`Delete "${subject.name}"?`)) return;
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/admin/subjects/${subject.id}`, {
        method:  "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success(`Deleted "${subject.name}"`);
      setSubjects((prev) => prev.filter((s) => s.id !== subject.id));
    } catch {
      toast.error("Could not delete subject");
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Subjects &amp; HTML Upload</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create a subject or select one below to upload or update its HTML file.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSubjects}
          className="p-2 rounded-lg border border-border hover:bg-secondary transition"
          title="Refresh"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Create New Subject */}
      <form onSubmit={handleCreate} className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <FolderPlus size={18} className="text-primary" />
          Create New Subject
        </h2>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1 text-muted-foreground">
              Subject Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mould Design, Jig & Fixture"
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 text-muted-foreground">
              Short Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview shown on subject card"
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={creating || !name.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-40 transition"
        >
          {creating ? <Loader2 size={15} className="animate-spin" /> : <FolderPlus size={15} />}
          Create Subject &amp; Upload HTML
        </button>
      </form>

      {/* Existing Subjects */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">All Subjects ({subjects.length})</h2>

        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-20 rounded-xl border border-border bg-card animate-pulse" />
            ))}
          </div>
        ) : subjects.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground">
            <BookOpen size={36} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No subjects yet. Create your first subject above!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {subjects.map((sub) => {
              const hasHtml = Boolean(sub.htmlContent);
              return (
                <div
                  key={sub.id}
                  className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-primary/40 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-base">{sub.name}</h3>
                      {hasHtml ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-500/15 text-green-400">
                          <FileCode2 size={12} />
                          {sub.htmlFilename || "HTML uploaded"}
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                          No HTML yet
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                      {sub.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/admin/subjects/${sub.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-medium hover:opacity-90 transition"
                    >
                      <Upload size={13} />
                      {hasHtml ? "Update HTML" : "Upload HTML"}
                    </Link>
                    <Link
                      href={`/subjects/${sub.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-secondary transition"
                    >
                      View <ExternalLink size={12} />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(sub)}
                      className="p-1.5 text-muted-foreground hover:text-destructive transition"
                      title="Delete subject"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
