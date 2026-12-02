"use client";
import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { Subject, Topic, Difficulty, Role } from "@/lib/schemas";

export interface Filters {
  subjectId?:  string;
  topicId?:    string;
  subtopic?:   string;
  difficulty?: Difficulty | "";
  role?:       Role | "";
}

interface FilterPanelProps {
  subjects:        Subject[];
  topics:          Topic[];
  filters:         Filters;
  onFiltersChange: (filters: Filters) => void;
  className?:      string;
}

const DIFFICULTIES: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];
const ROLES: Role[] = [
  "Tool Design Engineer",
  "Tool & Die Engineer",
  "Design Engineer",
  "Manufacturing Engineer",
  "Production Engineer",
  "Quality Engineer",
  "CAD/CAM Engineer",
  "Mechanical Engineer",
];

export function FilterPanel({ subjects, topics, filters, onFiltersChange, className }: FilterPanelProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedTopicSubtopics = topics.find((t) => t.id === filters.topicId)?.subtopics ?? [];

  const update = (patch: Partial<Filters>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  const clearAll = () => {
    onFiltersChange({});
  };

  const hasFilters = !!(filters.subjectId || filters.topicId || filters.subtopic || filters.difficulty || filters.role);

  const panelContent = (
    <div className="flex flex-col gap-3">
      {/* Subject */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Subject</label>
        <Select
          value={filters.subjectId ?? ""}
          onValueChange={(v) => update({ subjectId: v || undefined, topicId: undefined, subtopic: undefined })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All subjects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Topic */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Topic</label>
        <Select
          value={filters.topicId ?? ""}
          onValueChange={(v) => update({ topicId: v || undefined, subtopic: undefined })}
          disabled={!filters.subjectId}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All topics" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All topics</SelectItem>
            {topics.map((t) => (
              <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Subtopic */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Subtopic</label>
        <Select
          value={filters.subtopic ?? ""}
          onValueChange={(v) => update({ subtopic: v || undefined })}
          disabled={selectedTopicSubtopics.length === 0}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All subtopics" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All subtopics</SelectItem>
            {selectedTopicSubtopics.map((st) => (
              <SelectItem key={st} value={st}>{st}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Difficulty */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Difficulty</label>
        <Select
          value={filters.difficulty ?? ""}
          onValueChange={(v) => update({ difficulty: (v as Difficulty) || "" })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All levels" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All levels</SelectItem>
            {DIFFICULTIES.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Role */}
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Role</label>
        <Select
          value={filters.role ?? ""}
          onValueChange={(v) => update({ role: (v as Role) || "" })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All roles</SelectItem>
            {ROLES.map((r) => (
              <SelectItem key={r} value={r}>{r}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={clearAll} className="text-muted-foreground">
          <X className="h-3.5 w-3.5 mr-1" /> Clear all
        </Button>
      )}
    </div>
  );

  return (
    <div className={className}>
      {/* Mobile toggle */}
      <div className="lg:hidden mb-3">
        <Button variant="outline" size="sm" onClick={() => setMobileOpen((o) => !o)}>
          <SlidersHorizontal className="h-4 w-4 mr-2" />
          Filters {hasFilters && <span className="ml-1 text-primary">•</span>}
        </Button>
        {mobileOpen && (
          <div className="mt-3 p-4 border border-border rounded-lg bg-card">
            {panelContent}
          </div>
        )}
      </div>

      {/* Desktop always visible */}
      <div className="hidden lg:block">
        {panelContent}
      </div>
    </div>
  );
}
