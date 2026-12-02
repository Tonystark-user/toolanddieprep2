"use client";

import { useCallback, useEffect, useState } from "react";
import {
  MessageSquare,
  Send,
  Trash2,
  ShieldCheck,
  User as UserIcon,
  RefreshCw,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import type { MessageThread, Subject } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

function formatTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day:   "numeric",
    hour:  "2-digit",
    minute:"2-digit",
  });
}

export default function MessagesPage() {
  const { user, isAdmin, getIdToken } = useAuth();

  const [threads,  setThreads]  = useState<MessageThread[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading,  setLoading]  = useState(true);

  // New message form
  const [authorName,  setAuthorName]  = useState("");
  const [subjectName, setSubjectName] = useState("General");
  const [text,        setText]        = useState("");
  const [sending,     setSending]     = useState(false);

  // Per-thread reply inputs
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId,  setReplyingId]  = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setAuthorName(user.displayName ?? user.email?.split("@")[0] ?? "");
    }
  }, [user]);

  const loadData = useCallback(async () => {
    try {
      const [msgRes, subRes] = await Promise.all([
        authFetch("/api/messages"),
        authFetch("/api/subjects"),
      ]);
      if (msgRes.ok) {
        const msgData = await msgRes.json();
        setThreads(msgData.messages ?? []);
      }
      if (subRes.ok) {
        const subData = await subRes.json();
        setSubjects(subData.subjects ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function buildAuthHeaders(): Promise<HeadersInit> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (user) {
      try {
        const token = await getIdToken();
        headers.Authorization = `Bearer ${token}`;
      } catch {
        // ignore
      }
    }
    return headers;
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      toast.error("Please write a message first.");
      return;
    }

    setSending(true);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/messages", {
        method: "POST",
        headers,
        body: JSON.stringify({
          authorName:  authorName.trim() || "Student",
          subjectName: subjectName || "General",
          text:        text.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to send message");

      setThreads((prev) => [data.message, ...prev]);
      setText("");
      toast.success("Message sent!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  async function handleReply(messageId: string) {
    const replyText = (replyDrafts[messageId] ?? "").trim();
    if (!replyText) return;

    setReplyingId(messageId);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch(`/api/messages/${messageId}/reply`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          authorName: authorName.trim() || "Student",
          text:       replyText,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to reply");

      setThreads((prev) =>
        prev.map((t) =>
          t.id === messageId
            ? { ...t, replies: [...t.replies, data.reply], updatedAt: data.reply.createdAt }
            : t,
        ),
      );
      setReplyDrafts((prev) => ({ ...prev, [messageId]: "" }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send reply");
    } finally {
      setReplyingId(null);
    }
  }

  async function handleDelete(messageId: string) {
    if (!isAdmin) return;
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/admin/messages/${messageId}`, {
        method:  "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Delete failed");
      setThreads((prev) => prev.filter((t) => t.id !== messageId));
      toast.success("Message deleted");
    } catch {
      toast.error("Could not delete message");
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-primary" />
            Comments &amp; Messages
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Ask questions, leave feedback, or message directly with the Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="p-2 rounded-lg border border-border hover:bg-secondary transition"
          title="Refresh messages"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* New Message Form */}
      <form onSubmit={handleSendMessage} className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Your Name
            </label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="e.g. Niresh / Student"
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Topic / Subject
            </label>
            <select
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="General">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment or message for the Admin…"
            className="w-full rounded-lg border border-border bg-input p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-40 transition"
        >
          {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          Send Message
        </button>
      </form>

      {/* Threads List */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No messages yet. Start a conversation above!
        </div>
      ) : (
        <div className="space-y-4">
          {threads.map((thread) => (
            <div
              key={thread.id}
              className="rounded-xl border border-border bg-card p-5 space-y-4"
            >
              {/* Main Message */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-sm font-semibold">
                      {thread.isAdmin ? (
                        <ShieldCheck size={15} className="text-primary" />
                      ) : (
                        <UserIcon size={14} className="text-muted-foreground" />
                      )}
                      {thread.authorName}
                    </span>

                    {thread.isAdmin && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                        Admin
                      </span>
                    )}

                    <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                      {thread.subjectName}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      {formatTime(thread.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm whitespace-pre-wrap text-foreground/95 leading-relaxed">
                    {thread.text}
                  </p>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(thread.id)}
                    className="p-1.5 text-muted-foreground hover:text-destructive transition shrink-0"
                    title="Delete message"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>

              {/* Replies */}
              {thread.replies.length > 0 && (
                <div className="pl-4 border-l-2 border-border space-y-2.5">
                  {thread.replies.map((rep) => (
                    <div
                      key={rep.id}
                      className={`rounded-lg p-3 text-sm ${
                        rep.isAdmin
                          ? "bg-primary/10 border border-primary/25"
                          : "bg-background/60 border border-border"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-xs flex items-center gap-1">
                          {rep.isAdmin && <ShieldCheck size={13} className="text-primary" />}
                          {rep.authorName}
                        </span>
                        {rep.isAdmin && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                            Admin
                          </span>
                        )}
                        <span className="text-[11px] text-muted-foreground">
                          {formatTime(rep.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{rep.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Reply Box */}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={replyDrafts[thread.id] ?? ""}
                  onChange={(e) =>
                    setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleReply(thread.id);
                    }
                  }}
                  placeholder={isAdmin ? "Reply as Admin…" : "Write a reply…"}
                  className="flex-1 rounded-lg border border-border bg-input px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => handleReply(thread.id)}
                  disabled={replyingId === thread.id || !(replyDrafts[thread.id] ?? "").trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-secondary hover:bg-secondary/80 px-3.5 py-1.5 text-xs font-medium disabled:opacity-40 transition"
                >
                  {replyingId === thread.id ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Send size={13} />
                  )}
                  Reply
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
