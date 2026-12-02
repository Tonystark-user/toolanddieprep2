"use client";
import { useState, useEffect, useCallback } from "react";
import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { ProgressEntry } from "@/lib/schemas";

interface UseProgressReturn {
  progress: Record<string, ProgressEntry>;
  markViewed: (questionId: string) => Promise<void>;
  toggleMastered: (questionId: string) => Promise<void>;
  masteredCount: number;
  viewedCount: number;
}

export function useProgress(): UseProgressReturn {
  const { user } = useAuth();
  const [progress, setProgress] = useState<Record<string, ProgressEntry>>({});

  useEffect(() => {
    if (!user) {
      setProgress({});
      return;
    }
    const colRef = collection(db, "users", user.uid, "progress");
    const unsub = onSnapshot(
      colRef,
      (snap) => {
        const map: Record<string, ProgressEntry> = {};
        snap.forEach((d) => {
          map[d.id] = d.data() as ProgressEntry;
        });
        setProgress(map);
      },
      () => {
        // Ignore permission-denied if Firestore client rules aren't deployed yet
        setProgress({});
      },
    );
    return unsub;
  }, [user]);

  const markViewed = useCallback(
    async (questionId: string) => {
      if (!user) return;
      const existing = progress[questionId];
      if (existing?.viewed) return; // already viewed

      const batch = writeBatch(db);
      const progRef = doc(db, "users", user.uid, "progress", questionId);
      batch.set(
        progRef,
        {
          questionId,
          viewed: true,
          mastered: existing?.mastered ?? false,
          viewedAt: Date.now(),
        },
        { merge: true }
      );

      // Update aggregates on the parent user doc
      const userRef = doc(db, "users", user.uid);
      const newViewedCount = Object.values(progress).filter((p) => p.viewed).length + 1;
      batch.update(userRef, { viewedCount: newViewedCount });

      try {
        await batch.commit();
      } catch {
        // Ignore write errors if Firestore client rules aren't deployed yet
      }
    },
    [user, progress]
  );

  const toggleMastered = useCallback(
    async (questionId: string) => {
      if (!user) return;
      const existing = progress[questionId];
      const nowMastered = !(existing?.mastered ?? false);

      const batch = writeBatch(db);
      const progRef = doc(db, "users", user.uid, "progress", questionId);
      batch.set(
        progRef,
        {
          questionId,
          viewed: true,
          mastered: nowMastered,
          viewedAt: existing?.viewedAt ?? Date.now(),
          masteredAt: nowMastered ? Date.now() : undefined,
        },
        { merge: true }
      );

      const userRef = doc(db, "users", user.uid);
      const currentMastered = Object.values(progress).filter((p) => p.mastered).length;
      const newMasteredCount = nowMastered ? currentMastered + 1 : Math.max(0, currentMastered - 1);
      // Also ensure viewed
      const viewedCount = Object.values(progress).filter((p) => p.viewed).length + (existing?.viewed ? 0 : 1);
      const totalQ = 1; // placeholder denominator; real percent computed server-side
      batch.update(userRef, { masteredCount: newMasteredCount, viewedCount: viewedCount });

      try {
        await batch.commit();
      } catch {
        // Ignore write errors if Firestore client rules aren't deployed yet
      }
      void totalQ;
    },
    [user, progress]
  );

  const masteredCount = Object.values(progress).filter((p) => p.mastered).length;
  const viewedCount   = Object.values(progress).filter((p) => p.viewed).length;

  return { progress, markViewed, toggleMastered, masteredCount, viewedCount };
}
