"use client";

import { Suspense, useState, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Shuffle, StopCircle } from "lucide-react";
import { useProgress }   from "@/hooks/useProgress";
import { useBookmarks }  from "@/hooks/useBookmarks";
import { useSubjects }   from "@/hooks/useSubjects";
import { QuestionCard }  from "@/components/questions/QuestionCard";
import { QuestionSkeleton } from "@/components/questions/QuestionSkeleton";
import { FilterPanel, type Filters } from "@/components/filters/FilterPanel";
import { Progress }      from "@/components/ui/progress";
import { Button }        from "@/components/ui/button";
import type { Question, Topic } from "@/lib/schemas";

export default function PracticePage() {
  return (
    <Suspense fallback={<div className="space-y-4"><QuestionSkeleton /></div>}>
      <PracticeContent />
    </Suspense>
  );
}

function PracticeContent() {
  const searchParams = useSearchParams();
  const initSubjectId = searchParams.get("subjectId") ?? undefined;

  const { subjects } = useSubjects();
  const { progress, markViewed, toggleMastered } = useProgress();
  const { bookmarks, toggleBookmark }             = useBookmarks();

  const [,           setQuestions]  = useState<Question[]>([]);
  const [shuffled,   setShuffled]   = useState<Question[]>([]);
  const [current,    setCurrent]    = useState(0);
  const [loading,    setLoading]    = useState(true);
  const [filters,    setFilters]    = useState<Filters>({ subjectId: initSubjectId });
  const [topics,     setTopics]     = useState<Topic[]>([]);
  const [showSummary, setShowSummary] = useState(false);
  const [sessionViewed, setSessionViewed] = useState(0);

  const fetchQuestions = useCallback(async (f: Filters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ pageSize: "200" });
      if (f.subjectId)  params.set("subjectId",  f.subjectId);
      if (f.topicId)    params.set("topicId",    f.topicId);
      if (f.difficulty) params.set("difficulty", f.difficulty);
      if (f.role)       params.set("role",        f.role);
      const res  = await fetch(`/api/questions?${params}`);
      const data = await res.json() as { questions: Question[] };
      const arr  = [...data.questions].sort(() => Math.random() - 0.5);
      setQuestions(data.questions);
      setShuffled(arr);
      setCurrent(0);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuestions(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch topics when subjectId filter changes
  useEffect(() => {
    if (filters.subjectId) {
      fetch(`/api/topics?subjectId=${filters.subjectId}`)
        .then((r) => r.json())
        .then((d: { topics: Topic[] }) => setTopics(d.topics))
        .catch(() => {});
    } else {
      setTopics([]);
    }
  }, [filters.subjectId]);

  const handleFilters = useCallback((f: Filters) => {
    setFilters(f);
    fetchQuestions(f);
  }, [fetchQuestions]);

  const handleViewed = useCallback((id: string) => {
    markViewed(id);
    setSessionViewed((v) => v + 1);
  }, [markViewed]);

  const q = shuffled[current];
  const percent = shuffled.length > 0 ? Math.round(((current + 1) / shuffled.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Mixed Practice</h1>
          <p className="text-muted-foreground text-sm">Questions shuffled – no repeats in this session.</p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setShowSummary(true)}
        >
          <StopCircle className="h-4 w-4 mr-2" /> End Session
        </Button>
      </div>

      {/* Summary modal */}
      {showSummary && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl p-8 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="text-4xl">🎉</div>
            <h2 className="text-xl font-bold">Session Complete!</h2>
            <p className="text-muted-foreground text-sm">
              You expanded <span className="text-primary font-semibold">{sessionViewed}</span> questions
              {" "}and answered <span className="text-green-400 font-semibold">{Object.values(progress).filter((p) => p.mastered).length}</span> questions mastered overall.
            </p>
            <div className="flex gap-3 justify-center pt-2">
              <Button variant="outline" onClick={() => setShowSummary(false)}>
                Continue
              </Button>
              <Button onClick={() => { setShowSummary(false); fetchQuestions(filters); }}>
                <Shuffle className="h-4 w-4 mr-2" /> New Session
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Filters sidebar */}
        <aside className="lg:w-56 shrink-0">
          <FilterPanel
            subjects={subjects}
            topics={topics}
            filters={filters}
            onFiltersChange={handleFilters}
          />
        </aside>

        {/* Practice area */}
        <div className="flex-1 space-y-4">
          {/* Progress bar */}
          {shuffled.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Question {current + 1} of {shuffled.length}</span>
                <span className="font-medium text-primary">{percent}%</span>
              </div>
              <Progress value={percent} className="h-2" />
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <QuestionSkeleton key={i} />)}
            </div>
          ) : !q ? (
            <div className="text-center py-20 text-muted-foreground">
              No questions match your filters. Try adjusting them.
            </div>
          ) : (
            <QuestionCard
              question={q}
              isBookmarked={bookmarks.has(q.id)}
              isMastered={progress[q.id]?.mastered ?? false}
              onBookmark={toggleBookmark}
              onMastered={toggleMastered}
              onViewed={handleViewed}
              showNav
              hasPrev={current > 0}
              hasNext={current < shuffled.length - 1}
              onPrev={() => setCurrent((c) => Math.max(0, c - 1))}
              onNext={() => setCurrent((c) => Math.min(shuffled.length - 1, c + 1))}
            />
          )}
        </div>
      </div>
    </div>
  );
}
