"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useProgress }   from "@/hooks/useProgress";
import { useBookmarks }  from "@/hooks/useBookmarks";
import { QuestionCard }  from "@/components/questions/QuestionCard";
import { QuestionSkeleton } from "@/components/questions/QuestionSkeleton";
import type { Question } from "@/lib/schemas";

export default function MasteredPage() {
  const { progress, markViewed, toggleMastered } = useProgress();
  const { bookmarks, toggleBookmark }             = useBookmarks();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading,   setLoading]   = useState(true);

  const masteredIds = Object.entries(progress)
    .filter(([, e]) => e.mastered)
    .map(([id]) => id);

  useEffect(() => {
    if (masteredIds.length === 0) {
      setQuestions([]);
      setLoading(false);
      return;
    }

    async function fetchMastered() {
      setLoading(true);
      try {
        const res  = await fetch(`/api/questions?pageSize=200`);
        const data = await res.json() as { questions: Question[] };
        const idSet = new Set(masteredIds);
        setQuestions(data.questions.filter((q) => idSet.has(q.id)));
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    fetchMastered();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <CheckCircle2 className="h-6 w-6 text-green-400" /> Mastered Questions
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {masteredIds.length} question{masteredIds.length !== 1 ? "s" : ""} mastered
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <QuestionSkeleton key={i} />)}
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-20">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground font-medium">Nothing mastered yet — keep going! 💪</p>
          <p className="text-sm text-muted-foreground/70 mt-1">
            Click the ✓ check icon on any question to mark it as mastered.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              isBookmarked={bookmarks.has(q.id)}
              isMastered={progress[q.id]?.mastered ?? false}
              onBookmark={toggleBookmark}
              onMastered={toggleMastered}
              onViewed={markViewed}
            />
          ))}
        </div>
      )}
    </div>
  );
}
