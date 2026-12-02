"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import type { QueryDocumentSnapshot, DocumentData } from "firebase/firestore";
import { useDebounce } from "use-debounce";
import type { Question, Difficulty, Role } from "@/lib/schemas";

export interface QuestionFilters {
  subjectId?:  string;
  topicId?:    string;
  subtopic?:   string;
  difficulty?: Difficulty | "";
  role?:       Role | "";
  search?:     string;
  pageSize?:   number;
}

interface UseQuestionsReturn {
  questions: Question[];
  loading:   boolean;
  error:     string | null;
  hasMore:   boolean;
  loadMore:  () => void;
}

export function useQuestions(filters: QuestionFilters = {}): UseQuestionsReturn {
  const { subjectId, topicId, subtopic, difficulty, role, search, pageSize = 20 } = filters;

  const [debouncedSearch] = useDebounce(search ?? "", 300);

  const [questions, setQuestions]     = useState<Question[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [hasMore, setHasMore]         = useState(false);
  const lastDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  // Reset when filters change
  useEffect(() => {
    setQuestions([]);
    lastDocRef.current = null;
    fetchPage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId, topicId, subtopic, difficulty, role, debouncedSearch, pageSize]);

  const fetchPage = useCallback(
    async (reset = false) => {
      setLoading(true);
      setError(null);
      try {
        // Build query server-side via API route to avoid composite index complexity
        const params = new URLSearchParams();
        if (subjectId)   params.set("subjectId",  subjectId);
        if (topicId)     params.set("topicId",    topicId);
        if (subtopic)    params.set("subtopic",   subtopic);
        if (difficulty)  params.set("difficulty", difficulty);
        if (role)        params.set("role",        role);
        if (debouncedSearch) params.set("search", debouncedSearch);
        params.set("page",     reset ? "1" : String(Math.ceil((questions.length / pageSize) + 1)));
        params.set("pageSize", String(pageSize));

        const res  = await fetch(`/api/questions?${params.toString()}`);
        if (!res.ok) throw new Error("Failed to fetch questions");
        const data = await res.json() as { questions: Question[]; hasMore: boolean };

        setQuestions((prev) => reset ? data.questions : [...prev, ...data.questions]);
        setHasMore(data.hasMore);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subjectId, topicId, subtopic, difficulty, role, debouncedSearch, pageSize, questions.length]
  );

  const loadMore = useCallback(() => {
    if (!loading && hasMore) fetchPage(false);
  }, [loading, hasMore, fetchPage]);

  return { questions, loading, error, hasMore, loadMore };
}
