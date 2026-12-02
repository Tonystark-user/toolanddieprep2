// ─────────────────────────────────────────────────────────────────────────────
// /admin/review  –  Review Queue UI
// Lists all draftQuestions; allows approve/reject/edit/delete per card.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth }           from "@/contexts/AuthContext";
import toast                 from "react-hot-toast";
import { type DraftQuestion } from "@/lib/schemas";
import {
  CheckCircle2, XCircle, Trash2, ChevronDown, ChevronUp,
  AlertTriangle, Edit3, Save, X, Image as ImageIcon, RefreshCw
} from "lucide-react";

type ReviewFilter = "all" | "pending_review" | "approved" | "rejected";

interface ReviewStats {
  total: number; pending: number; approved: number; rejected: number;
}

export default function ReviewPage() {
  const { getIdToken }             = useAuth();
  const [filter, setFilter]        = useState<ReviewFilter>("pending_review");
  const [page, setPage]            = useState(1);
  const [questions, setQuestions]  = useState<DraftQuestion[]>([]);
  const [stats, setStats]          = useState<ReviewStats>({ total:0, pending:0, approved:0, rejected:0 });
  const [loading, setLoading]      = useState(false);
  const [hasMore, setHasMore]      = useState(false);
  const [expandedId, setExpandedId]= useState<string | null>(null);
  const [editingId, setEditingId]  = useState<string | null>(null);
  const [editDraft, setEditDraft]  = useState<Partial<DraftQuestion>>({});

  const fetchQuestions = useCallback(async (f: ReviewFilter, p: number) => {
    setLoading(true);
    try {
      const token = await getIdToken();
      const params = new URLSearchParams({ page: String(p), limit: "20" });
      if (f !== "all") params.set("status", f);
      const res = await fetch(`/api/admin/review?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQuestions(p === 1 ? data.questions : (prev) => [...prev, ...data.questions]);
      setStats({ total: data.total, pending: data.pending, approved: data.approved, rejected: data.rejected });
      setHasMore(data.hasMore);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load questions");
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    setPage(1);
    setQuestions([]);
    fetchQuestions(filter, 1);
  }, [filter, fetchQuestions]);

  async function reviewAction(draftId: string, action: "approve" | "reject" | "update", patch?: Partial<DraftQuestion>) {
    const token = await getIdToken();
    const res = await fetch(`/api/admin/review/${draftId}`, {
      method:  "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body:    JSON.stringify({ action, patch }),
    });
    const data = await res.json();
    if (!res.ok) { toast.error(data.error); return; }
    toast.success(action === "approve" ? "✅ Approved" : action === "reject" ? "❌ Rejected" : "💾 Saved");
    setQuestions((prev) => prev.map((q) =>
      q.id === draftId ? { ...q, status: data.status, ...(patch ?? {}) } : q
    ));
    setEditingId(null);
  }

  async function deleteQuestion(draftId: string) {
    if (!confirm("Permanently delete this draft?")) return;
    const token = await getIdToken();
    const res = await fetch(`/api/admin/review/${draftId}`, {
      method:  "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) { const d = await res.json(); toast.error(d.error); return; }
    toast.success("Deleted");
    setQuestions((prev) => prev.filter((q) => q.id !== draftId));
  }

  async function generateImage(draftId: string, question: string) {
    const diagramPrompt = prompt(`Diagram description for:\n"${question.slice(0, 80)}"\n\nEnter a diagram description:`);
    if (!diagramPrompt) return;
    const token = await getIdToken();
    toast.loading("Generating diagram…", { id: "img" });
    const res = await fetch("/api/admin/images/generate", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body:   JSON.stringify({ draftId, diagramPrompt }),
    });
    const data = await res.json();
    toast.dismiss("img");
    if (!res.ok) {
      toast.error(data.isConfigError ? `Config error: ${data.error}` : data.error);
      return;
    }
    toast.success("Diagram generated!");
    setQuestions((prev) => prev.map((q) =>
      q.id === draftId ? { ...q, diagramUrl: data.imageUrl, diagramPrompt } : q
    ));
  }

  const statusColor: Record<string, string> = {
    pending_review: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    approved:       "bg-green-500/20  text-green-400  border-green-500/30",
    rejected:       "bg-red-500/20    text-red-400    border-red-500/30",
    draft:          "bg-gray-500/20   text-gray-400   border-gray-500/30",
  };

  const diffColor: Record<string, string> = {
    Beginner:     "bg-green-500/20 text-green-400",
    Intermediate: "bg-yellow-500/20 text-yellow-400",
    Advanced:     "bg-red-500/20 text-red-400",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Review Queue</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Review, edit, approve or reject AI-generated questions before publishing.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total",    value: stats.total,    color: "text-foreground" },
          { label: "Pending",  value: stats.pending,  color: "text-yellow-400" },
          { label: "Approved", value: stats.approved, color: "text-green-400"  },
          { label: "Rejected", value: stats.rejected, color: "text-red-400"    },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4 text-center">
            <div className={`text-3xl font-bold ${color}`}>{value}</div>
            <div className="text-xs text-muted-foreground mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {(["all", "pending_review", "approved", "rejected"] as ReviewFilter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors
              ${filter === f
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"}`}
          >
            {f === "all" ? "All" : f === "pending_review" ? "Pending" : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Questions */}
      {loading && questions.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-border bg-card animate-pulse shimmer" />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <CheckCircle2 size={40} className="mx-auto mb-3 opacity-30" />
          <p>No questions in this category.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => {
            const isExpanded = expandedId === q.id;
            const isEditing  = editingId  === q.id;

            return (
              <div key={q.id} className={`rounded-xl border bg-card transition-all
                ${isExpanded ? "border-primary/40" : "border-border"}`}>
                {/* Card header */}
                <div
                  className="flex items-start gap-3 p-4 cursor-pointer"
                  onClick={() => setExpandedId(isExpanded ? null : q.id)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColor[q.status]}`}>
                        {q.status.replace("_", " ")}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${diffColor[q.difficulty]}`}>
                        {q.difficulty}
                      </span>
                      {q.flaggedFields && q.flaggedFields.length > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 flex items-center gap-1">
                          <AlertTriangle size={10} /> Flagged
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium line-clamp-2">{q.question}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {q.subject} › {q.topic} › {q.subtopic}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isExpanded ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
                  </div>
                </div>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="border-t border-border p-4 space-y-4">
                    {isEditing ? (
                      /* Edit form */
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Question</label>
                          <textarea
                            className="w-full mt-1 rounded-lg border border-border bg-input p-2 text-sm resize-y min-h-[80px]"
                            value={editDraft.question ?? q.question}
                            onChange={(e) => setEditDraft((d) => ({ ...d, question: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Answer (one bullet per line)</label>
                          <textarea
                            className="w-full mt-1 rounded-lg border border-border bg-input p-2 text-sm resize-y min-h-[100px] font-mono"
                            value={(editDraft.answer ?? q.answer).join("\n")}
                            onChange={(e) => setEditDraft((d) => ({ ...d, answer: e.target.value.split("\n") }))}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Key Tip</label>
                            <input
                              className="w-full mt-1 rounded-lg border border-border bg-input p-2 text-sm"
                              value={editDraft.keyTip ?? q.keyTip}
                              onChange={(e) => setEditDraft((d) => ({ ...d, keyTip: e.target.value }))}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Formula (optional)</label>
                            <input
                              className="w-full mt-1 rounded-lg border border-border bg-input p-2 text-sm font-mono"
                              value={editDraft.formula ?? q.formula ?? ""}
                              onChange={(e) => setEditDraft((d) => ({ ...d, formula: e.target.value || null }))}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Shop-floor Example</label>
                          <textarea
                            className="w-full mt-1 rounded-lg border border-border bg-input p-2 text-sm resize-y"
                            value={editDraft.example ?? q.example}
                            onChange={(e) => setEditDraft((d) => ({ ...d, example: e.target.value }))}
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => reviewAction(q.id, "update", editDraft)}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm hover:opacity-90"
                          >
                            <Save size={14} /> Save changes
                          </button>
                          <button
                            onClick={() => { setEditingId(null); setEditDraft({}); }}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm hover:bg-secondary"
                          >
                            <X size={14} /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Read-only expanded view */
                      <div className="space-y-3">
                        {q.flaggedFields && q.flaggedFields.length > 0 && (
                          <div className="rounded-lg bg-orange-500/10 border border-orange-500/30 p-3 text-sm text-orange-400">
                            <strong>⚠ Flagged for review:</strong> {q.reviewNotes || `Fields: ${q.flaggedFields.join(", ")}`}
                          </div>
                        )}

                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Answer</p>
                          <ul className="space-y-1">
                            {q.answer.map((a, i) => (
                              <li key={i} className="text-sm flex gap-2">
                                <span className="text-primary mt-0.5">•</span> {a}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                            <p className="text-xs font-semibold text-primary mb-1">Key Tip</p>
                            <p className="text-sm">{q.keyTip}</p>
                          </div>
                          {q.formula && (
                            <div className="rounded-lg border border-border bg-secondary p-3">
                              <p className="text-xs font-semibold text-muted-foreground mb-1">Formula</p>
                              <p className="text-sm font-mono">{q.formula}</p>
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg border border-border bg-secondary/50 p-3">
                          <p className="text-xs font-semibold text-muted-foreground mb-1">Shop-floor Example</p>
                          <p className="text-sm">{q.example}</p>
                        </div>

                        {/* Diagram */}
                        {q.diagramUrl ? (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-muted-foreground">Diagram</p>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={q.diagramUrl} alt="Diagram" className="rounded-lg max-w-sm border border-border" />
                            <div className="flex gap-2">
                              <button
                                onClick={() => generateImage(q.id, q.question)}
                                className="text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-secondary flex items-center gap-1"
                              >
                                <RefreshCw size={12} /> Regenerate
                              </button>
                              <button
                                onClick={async () => {
                                  const token = await getIdToken();
                                  await fetch(`/api/admin/images/generate?draftId=${q.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
                                  setQuestions((prev) => prev.map((x) => x.id === q.id ? { ...x, diagramUrl: null, diagramPrompt: null } : x));
                                }}
                                className="text-xs px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 flex items-center gap-1"
                              >
                                <Trash2 size={12} /> Discard
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => generateImage(q.id, q.question)}
                            className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg border border-border hover:bg-secondary"
                          >
                            <ImageIcon size={14} /> Generate Diagram (optional)
                          </button>
                        )}

                        {q.sourceReferences.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground mb-1">Sources</p>
                            <div className="flex flex-wrap gap-1">
                              {q.sourceReferences.map((ref, i) => (
                                <span key={i} className="text-xs px-2 py-0.5 rounded bg-secondary text-muted-foreground font-mono">{ref}</span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action bar */}
                    {!isEditing && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                        {q.status !== "approved" && (
                          <button
                            onClick={() => reviewAction(q.id, "approve")}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-500/20 text-green-400 hover:bg-green-500/30 text-sm"
                          >
                            <CheckCircle2 size={14} /> Approve
                          </button>
                        )}
                        {q.status !== "rejected" && (
                          <button
                            onClick={() => reviewAction(q.id, "reject")}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 text-sm"
                          >
                            <XCircle size={14} /> Reject
                          </button>
                        )}
                        <button
                          onClick={() => { setEditingId(q.id); setEditDraft({}); }}
                          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border hover:bg-secondary text-sm"
                        >
                          <Edit3 size={14} /> Edit
                        </button>
                        <button
                          onClick={() => deleteQuestion(q.id)}
                          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 text-sm ml-auto"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {hasMore && (
            <button
              onClick={() => { const nextPage = page + 1; setPage(nextPage); fetchQuestions(filter, nextPage); }}
              disabled={loading}
              className="w-full py-3 rounded-xl border border-border hover:bg-secondary text-sm text-muted-foreground disabled:opacity-50"
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

