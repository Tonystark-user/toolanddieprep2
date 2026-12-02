"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Eye } from "lucide-react";
import { useQuestions }  from "@/hooks/useQuestions";
import { useProgress }   from "@/hooks/useProgress";
import { useBookmarks }  from "@/hooks/useBookmarks";
import { QuestionCard }  from "@/components/questions/QuestionCard";
import { QuestionSkeleton } from "@/components/questions/QuestionSkeleton";
import { SearchBar }     from "@/components/search/SearchBar";
import { FilterPanel, type Filters } from "@/components/filters/FilterPanel";
import { Button }        from "@/components/ui/button";
import { Skeleton }      from "@/components/ui/skeleton";
import type { Subject, Topic } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

export default function TopicPage() {
  const params  = useParams<{ topicId: string }>();
  const topicId = params.topicId;

  const [topic,   setTopic]   = useState<Topic | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [search,  setSearch]  = useState("");
  const [filters, setFilters] = useState<Filters>({ topicId });
  const [metaLoading, setMetaLoading] = useState(true);

  const { questions, loading, hasMore, loadMore } = useQuestions({
    ...filters,
    topicId,
    search,
  });
  const { progress, markViewed, toggleMastered } = useProgress();
  const { bookmarks, toggleBookmark }             = useBookmarks();

  useEffect(() => {
    async function loadMeta() {
      setMetaLoading(true);
      try {
        const topicsRes = await fetch(`/api/topics?subjectId=placeholder`);
        // We don't know subjectId here; fetch all and filter
        // Better: encode subjectId in topic docs - fetch by topicId from questions
        // For now fetch subjects then topics via a broader approach
        // A simpler approach: topics are fetched per question's subjectId
        // We'll fetch a question first to get subjectId
        const qRes  = await fetch(`/api/questions?topicId=${topicId}&pageSize=1`);
        const qData = await qRes.json() as { questions: Array<{ subjectId: string; topic: string; subject: string }> };
        if (qData.questions.length > 0) {
          const { subjectId, topic: topicName } = qData.questions[0];
          const [subjectsRes, topicsRes2] = await Promise.all([
            authFetch("/api/subjects"),
            fetch(`/api/topics?subjectId=${subjectId}`),
          ]);
          const subjectsData = await subjectsRes.json() as { subjects: Subject[] };
          const topicsData   = await topicsRes2.json()  as { topics: Topic[] };
          setSubject(subjectsData.subjects.find((s) => s.id === subjectId) ?? null);
          setTopic(topicsData.topics.find((t) => t.id === topicId) ?? {
            id: topicId, subjectId, name: topicName, subtopics: [], questionCount: 0, createdAt: 0, updatedAt: 0,
          });
        }
        void topicsRes;
      } catch {
        // silent
      } finally {
        setMetaLoading(false);
      }
    }
    loadMeta();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId]);

  const handleSearch    = useCallback((v: string) => setSearch(v), []);
  const handleFilters   = useCallback((f: Filters) => setFilters(f), []);
  const viewedCount     = questions.filter((q) => progress[q.id]?.viewed).length;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      {metaLoading ? (
        <Skeleton className="h-4 w-48" />
      ) : (
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground flex-wrap">
          <Link href="/subjects" className="hover:text-foreground">Subjects</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          {subject && (
            <>
              <Link href={`/subjects/${subject.id}`} className="hover:text-foreground">{subject.name}</Link>
              <ChevronRight className="h-3.5 w-3.5" />
            </>
          )}
          <span className="text-foreground font-medium">{topic?.name ?? topicId}</span>
        </nav>
      )}

      {/* Progress indicator */}
      {!loading && questions.length > 0 && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Eye className="h-4 w-4" />
          <span>{viewedCount} of {questions.length} viewed</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar filters */}
        <aside className="lg:w-56 shrink-0">
          <FilterPanel
            subjects={subject ? [subject] : []}
            topics={topic ? [topic] : []}
            filters={filters}
            onFiltersChange={handleFilters}
          />
        </aside>

        {/* Main content */}
        <div className="flex-1 space-y-4">
          <SearchBar onChange={handleSearch} />

          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => <QuestionSkeleton key={i} />)}
            </div>
          ) : questions.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              No questions found. Try adjusting your filters.
            </div>
          ) : (
            <>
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

              {hasMore && (
                <div className="flex justify-center pt-4">
                  <Button variant="outline" onClick={loadMore}>
                    Load more
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
