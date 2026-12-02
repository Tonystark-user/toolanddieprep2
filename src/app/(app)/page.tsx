"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Layers, Trophy, TrendingUp, ArrowRight } from "lucide-react";
import { useAuth }   from "@/contexts/AuthContext";
import { StatCard }  from "@/components/dashboard/StatCard";
import { SubjectCard } from "@/components/dashboard/SubjectCard";
import { Skeleton }  from "@/components/ui/skeleton";
import { Button }    from "@/components/ui/button";
import type { Subject } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

interface StatsData {
  totalSubjects:  number;
  totalTopics:    number;
  totalQuestions: number;
  userProgress: {
    viewed:     number;
    mastered:   number;
    bookmarked: number;
    percent:    number;
    lastStudiedSubjectId: string | null;
  };
}

export default function DashboardPage() {
  const { user, getIdToken } = useAuth();
  const [stats,    setStats]    = useState<StatsData | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const headers: HeadersInit = {};
        if (user) {
          const token = await getIdToken();
          headers.Authorization = `Bearer ${token}`;
        }

        const [statsRes, subjectsRes] = await Promise.all([
          fetch("/api/stats", { headers }),
          authFetch("/api/subjects"),
        ]);

        if (statsRes.ok) {
          const statsData = await statsRes.json() as StatsData;
          setStats(statsData);
        }
        if (subjectsRes.ok) {
          const subjectsData = await subjectsRes.json() as { subjects: Subject[] };
          setSubjects(subjectsData.subjects ?? []);
        }
      } catch {
        // silent; show empty
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user, getIdToken]);

  const displayName = user?.displayName ?? user?.email?.split("@")[0] ?? "there";

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">
            Welcome back, <span className="text-primary">{displayName}</span> 👋
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Keep studying — your next role is closer than you think.
          </p>
        </div>
        {stats?.userProgress.lastStudiedSubjectId && (
          <Button asChild variant="outline">
            <Link href={`/subjects/${stats.userProgress.lastStudiedSubjectId}`}>
              Continue where you left off <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>

      {/* Stat cards */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Layers}     value={subjects.length}                label="Total Subjects"  />
          <StatCard icon={BookOpen}   value={stats?.totalTopics    ?? 0}     label="Total Topics"    />
          <StatCard icon={TrendingUp} value={stats?.totalQuestions ?? 0}     label="Total Questions" />
          <StatCard icon={Trophy}     value={stats?.userProgress.percent ?? 0} label="Your Progress %" />
        </div>
      )}

      {/* All Subjects */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">All Subjects</h2>
          <Link href="/subjects" className="text-sm text-primary hover:underline">
            View all →
          </Link>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-52 rounded-lg" />)}
          </div>
        ) : subjects.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            No subjects yet — check back soon.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((s) => (
              <SubjectCard key={s.id} subject={s} progressPercent={0} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
