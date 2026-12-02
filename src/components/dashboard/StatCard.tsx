"use client";
import { useEffect, useRef, useState } from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  icon:      LucideIcon;
  value:     number;
  label:     string;
  className?: string;
}

export function StatCard({ icon: Icon, value, label, className }: StatCardProps) {
  const [displayed, setDisplayed] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const duration = 800;
    const start    = performance.now();
    const from     = 0;
    const to       = value;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease out
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(from + (to - from) * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [value]);

  return (
    <div className={cn("rounded-lg border border-border bg-card p-5 flex items-center gap-4", className)}>
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 shrink-0">
        <Icon className="h-6 w-6 text-primary" />
      </div>
      <div>
        <div className="text-2xl font-bold tabular-nums">{displayed.toLocaleString()}</div>
        <div className="text-sm text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}
