// ─────────────────────────────────────────────────────────────────────────────
// src/lib/utils.ts  –  shadcn/ui class-name helper + shared utilities
// ─────────────────────────────────────────────────────────────────────────────
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes safely (shadcn/ui convention). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Convert a Firestore Timestamp or epoch-ms number to a Date. */
export function toDate(value: number | { seconds: number }): Date {
  if (typeof value === "number") return new Date(value);
  return new Date(value.seconds * 1000);
}

/** Format epoch-ms as "12 Nov 2024". */
export function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString("en-GB", {
    day:   "numeric",
    month: "short",
    year:  "numeric",
  });
}

/** Truncate a string to `max` characters with an ellipsis. */
export function truncate(str: string, max: number): string {
  return str.length <= max ? str : str.slice(0, max - 1) + "…";
}

/** Sleep for `ms` milliseconds (for exponential back-off). */
export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Exponential back-off retry wrapper.
 * @param fn         Async function to retry.
 * @param maxRetries Max attempts (default 4).
 * @param baseMs     Initial wait in ms (doubles each attempt, default 500).
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 4,
  baseMs = 500,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await sleep(baseMs * 2 ** attempt + Math.random() * 100);
      }
    }
  }
  throw lastErr;
}

