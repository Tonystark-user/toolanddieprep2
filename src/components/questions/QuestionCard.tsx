"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  ChevronDown,
  ChevronUp,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  FlaskConical,
  BookOpen,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { Question, Difficulty } from "@/lib/schemas";
import type { BadgeProps } from "@/components/ui/badge";

interface QuestionCardProps {
  question:    Question;
  isBookmarked?: boolean;
  isMastered?:   boolean;
  onBookmark?:   (id: string) => void;
  onMastered?:   (id: string) => void;
  onViewed?:     (id: string) => void;
  onPrev?:       () => void;
  onNext?:       () => void;
  hasPrev?:      boolean;
  hasNext?:      boolean;
  showNav?:      boolean;
}

function difficultyVariant(d: Difficulty): BadgeProps["variant"] {
  if (d === "Beginner")     return "beginner";
  if (d === "Intermediate") return "intermediate";
  return "advanced";
}

export function QuestionCard({
  question,
  isBookmarked = false,
  isMastered   = false,
  onBookmark,
  onMastered,
  onViewed,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  showNav = false,
}: QuestionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewFiredRef = useRef(false);

  useEffect(() => {
    if (expanded && !viewFiredRef.current) {
      viewTimerRef.current = setTimeout(() => {
        viewFiredRef.current = true;
        onViewed?.(question.id);
      }, 2000);
    }
    if (!expanded && viewTimerRef.current) {
      clearTimeout(viewTimerRef.current);
    }
    return () => {
      if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
    };
  }, [expanded, question.id, onViewed]);

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card text-card-foreground transition-all duration-200 card-hover",
        expanded && "border-primary/40 shadow-lg shadow-primary/5"
      )}
    >
      {/* Header – always visible, click to toggle */}
      <button
        className="w-full text-left p-4 sm:p-5 focus:outline-none"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
      >
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2 flex-wrap">
              <span>{question.subject}</span>
              <ChevronRight className="h-3 w-3" />
              <span>{question.topic}</span>
              {question.subtopic && (
                <>
                  <ChevronRight className="h-3 w-3" />
                  <span>{question.subtopic}</span>
                </>
              )}
            </div>

            {/* Question text */}
            <p className="text-sm sm:text-base font-medium leading-snug">{question.question}</p>

            {/* Badges */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Badge variant={difficultyVariant(question.difficulty)}>
                {question.difficulty}
              </Badge>
              {question.roles.slice(0, 2).map((r) => (
                <Badge key={r} variant="outline" className="text-xs truncate max-w-[180px]">
                  {r}
                </Badge>
              ))}
              {question.roles.length > 2 && (
                <Badge variant="secondary">+{question.roles.length - 2}</Badge>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => onBookmark?.(question.id)}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                isBookmarked
                  ? "text-primary"
                  : "text-muted-foreground hover:text-primary"
              )}
              title={isBookmarked ? "Remove bookmark" : "Bookmark"}
            >
              {isBookmarked ? (
                <BookmarkCheck className="h-5 w-5" />
              ) : (
                <Bookmark className="h-5 w-5" />
              )}
            </button>
            <button
              onClick={() => onMastered?.(question.id)}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                isMastered
                  ? "text-green-400"
                  : "text-muted-foreground hover:text-green-400"
              )}
              title={isMastered ? "Mark as not mastered" : "Mark as mastered"}
            >
              <CheckCircle2 className="h-5 w-5" />
            </button>
            <span className="text-muted-foreground ml-1">
              {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </span>
          </div>
        </div>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 space-y-4 border-t border-border/50 pt-4">
          {/* Answer bullets */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">
              Answer
            </h4>
            <ul className="space-y-1.5">
              {question.answer.map((bullet, i) => (
                <li key={i} className="flex gap-2 text-sm leading-relaxed">
                  <span className="text-primary mt-0.5 shrink-0">•</span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Key Tip */}
          <div className="rounded-md border border-cyan-500/40 bg-cyan-500/10 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <Lightbulb className="h-4 w-4 text-cyan-400" />
              <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">Key Tip</span>
            </div>
            <p className="text-sm text-foreground/90">{question.keyTip}</p>
          </div>

          {/* Formula */}
          {question.formula && (
            <div className="rounded-md border border-border bg-muted/40 p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <FlaskConical className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Formula</span>
              </div>
              <pre className="text-sm font-mono text-foreground whitespace-pre-wrap">{question.formula}</pre>
            </div>
          )}

          {/* Shop-floor example */}
          <div className="rounded-md border border-border bg-muted/20 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <Wrench className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Shop-Floor Example</span>
            </div>
            <p className="text-sm leading-relaxed">{question.example}</p>
          </div>

          {/* Source references */}
          {question.sourceReferences.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Sources</span>
              </div>
              <ul className="space-y-0.5">
                {question.sourceReferences.map((ref, i) => (
                  <li key={i} className="text-xs text-muted-foreground">{ref}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Diagram */}
          {question.diagramUrl && (
            <div className="relative w-full max-h-64 overflow-hidden rounded-md border border-border">
              <Image
                src={question.diagramUrl}
                alt={question.diagramPrompt ?? "Question diagram"}
                width={800}
                height={400}
                className="object-contain w-full"
              />
            </div>
          )}

          {/* Prev/Next nav */}
          {showNav && (
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={onPrev}
                disabled={!hasPrev}
                className={cn(
                  "flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-border transition-colors",
                  hasPrev
                    ? "hover:bg-muted text-foreground"
                    : "opacity-40 cursor-not-allowed text-muted-foreground"
                )}
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button
                onClick={onNext}
                disabled={!hasNext}
                className={cn(
                  "flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-border transition-colors",
                  hasNext
                    ? "hover:bg-muted text-foreground"
                    : "opacity-40 cursor-not-allowed text-muted-foreground"
                )}
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
