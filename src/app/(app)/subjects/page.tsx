"use client";

import { useState, useCallback } from "react";
import { useSubjects } from "@/hooks/useSubjects";
import { SubjectCard } from "@/components/dashboard/SubjectCard";
import { SearchBar }   from "@/components/search/SearchBar";
import { Skeleton }    from "@/components/ui/skeleton";

export default function SubjectsPage() {
  const { subjects, loading } = useSubjects();
  const [search, setSearch]   = useState("");

  const handleSearch = useCallback((v: string) => setSearch(v), []);

  const filtered = subjects.filter(
    (s) =>
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold mb-1">All Subjects</h1>
        <p className="text-muted-foreground text-sm">Browse all preparation subjects for Tool &amp; Die roles.</p>
      </div>

      <SearchBar placeholder="Search subjects…" onChange={handleSearch} className="max-w-md" />

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-52 rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          {search ? `No subjects matching "${search}".` : "No subjects published yet."}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <SubjectCard key={s.id} subject={s} progressPercent={0} />
          ))}
        </div>
      )}
    </div>
  );
}
