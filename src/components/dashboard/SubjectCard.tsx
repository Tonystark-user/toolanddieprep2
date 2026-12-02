"use client";
import { useRouter } from "next/navigation";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { BookOpen, Layers, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Subject } from "@/lib/schemas";

interface SubjectCardProps {
  subject:        Subject;
  progressPercent?: number;
  className?:     string;
}

export function SubjectCard({ subject, progressPercent = 0, className }: SubjectCardProps) {
  const router = useRouter();

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-5 flex flex-col gap-3 card-hover transition-all duration-200",
        className
      )}
    >
      <div>
        <h3 className="font-semibold text-base leading-snug mb-1">{subject.name}</h3>
        <p className="text-sm text-muted-foreground line-clamp-2">{subject.description}</p>
      </div>

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" />
          {subject.topicCount} topics
        </span>
        <span className="flex items-center gap-1">
          <BookOpen className="h-3.5 w-3.5" />
          {subject.questionCount} questions
        </span>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-muted-foreground">Progress</span>
          <span className="font-medium text-primary">{progressPercent}%</span>
        </div>
        <Progress value={progressPercent} className="h-1.5" />
      </div>

      <Button
        variant="outline"
        size="sm"
        className="mt-auto w-full border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
        onClick={() => router.push(`/subjects/${subject.id}`)}
      >
        <Play className="h-3.5 w-3.5 mr-2" /> Start
      </Button>
    </div>
  );
}
