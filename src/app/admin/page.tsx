// ─────────────────────────────────────────────────────────────────────────────
// /admin  –  Admin Dashboard Overview
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { authFetch } from "@/lib/firebase/auth-fetch";
import {
  Upload,
  FlaskConical,
  ClipboardList,
  BookOpen,
  Settings2,
  ArrowRight,
  CheckCircle2,
  Clock,
} from "lucide-react";

interface AdminOverview {
  pendingReview: number;
  approvedDrafts: number;
  totalDrafts: number;
  publishedSubjects: number;
  recentJobs: Array<{ id: string; type: string; status: string; createdAt: number }>;
}

export default function AdminPage() {
  const { getIdToken, user } = useAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await getIdToken();
        const headers = { Authorization: `Bearer ${token}` };

        const [reviewRes, jobsRes, subjectsRes] = await Promise.all([
          fetch("/api/admin/review?limit=1", { headers }),
          fetch("/api/admin/jobs", { headers }),
          authFetch("/api/subjects"),
        ]);

        const reviewData = reviewRes.ok ? await reviewRes.json() : {};
        const jobsData = jobsRes.ok ? await jobsRes.json() : {};
        const subjectsData = subjectsRes.ok ? await subjectsRes.json() : {};

        if (active) {
          setOverview({
            pendingReview: reviewData.pending ?? 0,
            approvedDrafts: reviewData.approved ?? 0,
            totalDrafts: reviewData.total ?? 0,
            publishedSubjects: (subjectsData.subjects ?? []).length,
            recentJobs: (jobsData.jobs ?? []).slice(0, 5),
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [getIdToken]);

  const cards = [
    {
      href: "/admin/upload",
      title: "1. Upload & Pass 0",
      desc: "Upload semester folders or standalone PDFs/DOCX and extract clean text locally.",
      icon: <Upload size={20} className="text-primary" />,
    },
    {
      href: "/admin/process",
      title: "2. AI Pipeline (Pass 1 & 2)",
      desc: "Extract master outline and generate balanced interview Q&A drafts via Gemini.",
      icon: <FlaskConical size={20} className="text-primary" />,
    },
    {
      href: "/admin/review",
      title: "3. Review Queue",
      desc: "Inspect, edit, approve/reject drafts, and generate on-demand diagrams.",
      icon: <ClipboardList size={20} className="text-primary" />,
      badge: overview ? `${overview.pendingReview} pending` : undefined,
    },
    {
      href: "/admin/subjects",
      title: "4. Subjects & Publish",
      desc: "Publish approved drafts into the live Firestore catalog with atomic counts.",
      icon: <BookOpen size={20} className="text-primary" />,
      badge: overview ? `${overview.approvedDrafts} ready` : undefined,
    },
    {
      href: "/admin/settings",
      title: "Settings",
      desc: "Inspect active Gemini models, target question count, and batch sizes.",
      icon: <Settings2 size={20} className="text-primary" />,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Admin Control Center</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Signed in as <span className="text-foreground font-medium">{user?.email}</span>.
          Manage content ingestion, AI generation, review, and publishing.
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Pending Review</p>
          <p className="text-2xl font-bold text-yellow-400 mt-1">
            {loading ? "…" : overview?.pendingReview ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Approved Drafts</p>
          <p className="text-2xl font-bold text-green-400 mt-1">
            {loading ? "…" : overview?.approvedDrafts ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Drafts</p>
          <p className="text-2xl font-bold mt-1">
            {loading ? "…" : overview?.totalDrafts ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Published Subjects</p>
          <p className="text-2xl font-bold text-primary mt-1">
            {loading ? "…" : overview?.publishedSubjects ?? 0}
          </p>
        </div>
      </div>

      {/* Workflow cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="rounded-xl border border-border bg-card p-5 card-hover flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  {c.icon}
                </div>
                {c.badge && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/15 text-primary font-medium">
                    {c.badge}
                  </span>
                )}
              </div>
              <div>
                <h2 className="font-semibold">{c.title}</h2>
                <p className="text-xs text-muted-foreground mt-1">{c.desc}</p>
              </div>
            </div>
            <div className="flex items-center text-xs text-primary font-medium">
              Open <ArrowRight size={14} className="ml-1" />
            </div>
          </Link>
        ))}
      </div>

      {/* Recent jobs */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Clock size={16} className="text-primary" /> Recent Pipeline Jobs
          </h2>
          <Link href="/admin/process" className="text-xs text-primary hover:underline">
            View all →
          </Link>
        </div>
        {loading ? (
          <p className="text-xs text-muted-foreground">Loading jobs…</p>
        ) : !overview?.recentJobs.length ? (
          <p className="text-xs text-muted-foreground">No pipeline jobs run yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {overview.recentJobs.map((j) => (
              <div key={j.id} className="py-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={14} className={j.status === "completed" ? "text-green-400" : "text-muted-foreground"} />
                  <span className="font-mono uppercase bg-secondary px-2 py-0.5 rounded">{j.type}</span>
                  <span className="text-muted-foreground font-mono">{j.id.slice(0, 8)}</span>
                </div>
                <span className="capitalize text-muted-foreground">{j.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
