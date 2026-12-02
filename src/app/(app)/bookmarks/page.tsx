"use client";

import { useEffect, useState, useCallback } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { useBookmarks }  from "@/hooks/useBookmarks";
import { useProgress }   from "@/hooks/useProgress";
import { QuestionCard }  from "@/components/questions/QuestionCard";
import { QuestionSkeleton } from "@/components/questions/QuestionSkeleton";
import { Button }        from "@/components/ui/button";
import toast             from "react-hot-toast";
import type { Question } from "@/lib/schemas";

export default function BookmarksPage() {
  const { bookmarks, toggleBookmark } = useBookmarks();
  const { progress, markViewed, toggleMastered } = useProgress();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading,   setLoading]   = useState(true);

  const bookmarkIds = Array.from(bookmarks);

  useEffect(() => {
    if (bookmarkIds.length === 0) {
      setQuestions([]);
      setLoading(false);
      return;
    }

    async function fetchBookmarked() {
      setLoading(true);
      try {
        // Fetch each question by id via search; batch by batches of 10
        const results: Question[] = [];
        // We fetch all questions and filter client-side (small scale)
        // For a production app, use a batch get endpoint
        const res  = await fetch(`/api/questions?pageSize=200`);
        const data = await res.json() as { questions: Question[] };
        const idSet = new Set(bookmarkIds);
        results.push(...data.questions.filter((q) => idSet.has(q.id)));
        setQuestions(results);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }
    fetchBookmarked();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarks.size]);

  const removeAll = useCallback(async () => {
    for (const id of bookmarkIds) {
      await toggleBookmark(id);
    }
    toast.success("All bookmarks removed.");
  }, [bookmarkIds, toggleBookmark]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bookmark className="h-6 w-6 text-primary" /> Bookmarks
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {bookmarkIds.length} bookmarked question{bookmarkIds.length !== 1 ? "s" : ""}
          </p>
        </div>
        {bookmarkIds.length > 0 && (
          <Button variant="destructive" size="sm" onClick={removeAll}>
            <Trash2 className="h-4 w-4 mr-2" /> Remove all
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <QuestionSkeleton key={i} />)}
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-20">
          <Bookmark className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No bookmarks yet.</p>
          <p className="text-sm text-muted-foreground/70 mt-1">Click the bookmark icon on any question to save it here.</p>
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
