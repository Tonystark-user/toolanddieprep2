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

interface UseBookmarksReturn {
  bookmarks: Set<string>;
  toggleBookmark: (questionId: string) => Promise<void>;
  bookmarkedCount: number;
}

export function useBookmarks(): UseBookmarksReturn {
  const { user } = useAuth();
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) {
      setBookmarks(new Set());
      return;
    }
    const colRef = collection(db, "users", user.uid, "bookmarks");
    const unsub = onSnapshot(
      colRef,
      (snap) => {
        const ids = new Set<string>();
        snap.forEach((d) => ids.add(d.id));
        setBookmarks(ids);
      },
      () => {
        // Ignore permission-denied if Firestore client rules aren't deployed yet
        setBookmarks(new Set());
      },
    );
    return unsub;
  }, [user]);

  const toggleBookmark = useCallback(
    async (questionId: string) => {
      if (!user) return;
      const batch = writeBatch(db);
      const bmRef  = doc(db, "users", user.uid, "bookmarks", questionId);
      const userRef = doc(db, "users", user.uid);
      const isBookmarked = bookmarks.has(questionId);

      if (isBookmarked) {
        batch.delete(bmRef);
        batch.update(userRef, { bookmarkedCount: Math.max(0, bookmarks.size - 1) });
      } else {
        batch.set(bmRef, { questionId, createdAt: Date.now() });
        batch.update(userRef, { bookmarkedCount: bookmarks.size + 1 });
      }
      try {
        await batch.commit();
      } catch {
        // Ignore write errors if Firestore client rules aren't deployed yet
      }
    },
    [user, bookmarks]
  );

  return { bookmarks, toggleBookmark, bookmarkedCount: bookmarks.size };
}
