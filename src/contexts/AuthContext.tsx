// ─────────────────────────────────────────────────────────────────────────────
// Auth Context  –  wraps Firebase Auth state for the entire client tree.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AuthContextValue {
  user:        User | null;
  loading:     boolean;
  isAdmin:     boolean;
  login:       (email: string, password: string) => Promise<void>;
  register:    (email: string, password: string, displayName: string) => Promise<void>;
  logout:      () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  /** Current Firebase ID token (refreshed automatically). */
  getIdToken:  () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,    setUser]    = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const checkAdmin = useCallback(async (u: User) => {
    try {
      const token = await u.getIdToken();
      const res = await fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const adminFlag = data.isAdmin === true;
        setIsAdmin(adminFlag);
        if (adminFlag) {
          // Force-refresh ID token so the { admin: true } custom claim is active immediately
          await u.getIdToken(true);
        }
        return;
      }
      const snap = await getDoc(doc(db, "users", u.uid));
      setIsAdmin(snap.exists() ? (snap.data()?.isAdmin === true) : false);
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) await checkAdmin(u);
      else   setIsAdmin(false);
      setLoading(false);
    });
    return unsub;
  }, [checkAdmin]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const login = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(newUser, { displayName });

      // Create the user profile doc.  isAdmin is set server-side after first
      // authenticated request; we default to false here.
      await setDoc(doc(db, "users", newUser.uid), {
        uid:              newUser.uid,
        email:            email.toLowerCase(),
        displayName,
        createdAt:        serverTimestamp(),
        lastLoginAt:      serverTimestamp(),
        progressPercent:  0,
        viewedCount:      0,
        masteredCount:    0,
        bookmarkedCount:  0,
      }, { merge: true });
    },
    [],
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const getIdToken = useCallback(async () => {
    if (!user) throw new Error("Not authenticated");
    return user.getIdToken();
  }, [user]);

  return (
    <AuthContext.Provider
      value={{ user, loading, isAdmin, login, register, logout, resetPassword, getIdToken }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

