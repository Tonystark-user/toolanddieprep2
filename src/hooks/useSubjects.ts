"use client";
import { useState, useEffect } from "react";
import type { Subject } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

interface UseSubjectsReturn {
  subjects: Subject[];
  loading:  boolean;
  error:    string | null;
}

let _cache: Subject[] | null = null;

export function useSubjects(): UseSubjectsReturn {
  const [subjects, setSubjects] = useState<Subject[]>(_cache ?? []);
  const [loading, setLoading]   = useState(!_cache);
  const [error, setError]       = useState<string | null>(null);

  useEffect(() => {
    if (_cache) {
      setSubjects(_cache);
      setLoading(false);
      return;
    }
    setLoading(true);
    authFetch("/api/subjects")
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load subjects");
        return r.json();
      })
      .then((data: { subjects: Subject[] }) => {
        _cache = data.subjects;
        setSubjects(data.subjects);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unknown error"))
      .finally(() => setLoading(false));
  }, []);

  return { subjects, loading, error };
}
