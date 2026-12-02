// ─────────────────────────────────────────────────────────────────────────────
// Firestore job-queue helpers  –  SERVER-SIDE ONLY
// All reads/writes go through adminDb (Firebase Admin SDK).
// ─────────────────────────────────────────────────────────────────────────────
import { FieldValue } from "firebase-admin/firestore";
import { adminDb }    from "@/lib/firebase/admin";
import { AdminJob }   from "@/lib/schemas";

const COLLECTION = "adminJobs";

// ── Helpers ───────────────────────────────────────────────────────────────────

function col() {
  return adminDb.collection(COLLECTION);
}

function doc(jobId: string) {
  return col().doc(jobId);
}

// ── Exports ───────────────────────────────────────────────────────────────────

/**
 * Create a new job document with status "pending".
 * Returns the auto-generated jobId.
 */
export async function createJob(
  type: AdminJob["type"],
  sourceFiles: string[],
): Promise<string> {
  const now = Date.now();
  const ref = col().doc(); // auto-id
  const job: Omit<AdminJob, "id"> = {
    type,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    totalSteps: sourceFiles.length,
    completedSteps: 0,
    sourceFiles,
    fileResults: [],
  };
  await ref.set({ id: ref.id, ...job });
  return ref.id;
}

/**
 * Atomically apply a partial patch to an existing job document.
 * Always stamps updatedAt.
 */
export async function updateJobProgress(
  jobId: string,
  patch: Partial<AdminJob>,
): Promise<void> {
  await doc(jobId).update({
    ...patch,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/** Fetch a single job document. Returns null if not found. */
export async function getJob(jobId: string): Promise<AdminJob | null> {
  const snap = await doc(jobId).get();
  if (!snap.exists) return null;
  return snap.data() as AdminJob;
}

/** Mark job as failed and record the error message. */
export async function failJob(jobId: string, error: string): Promise<void> {
  await doc(jobId).update({
    status: "failed",
    error,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/** Mark job as completed and stamp completedAt. */
export async function completeJob(jobId: string): Promise<void> {
  await doc(jobId).update({
    status: "completed",
    completedAt: Date.now(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Returns the most recent non-failed job of the given type, or null.
 * Used to prevent duplicate concurrent runs.
 */
export async function getActiveJob(
  type: AdminJob["type"],
): Promise<AdminJob | null> {
  const snap = await col()
    .where("type", "==", type)
    .where("status", "in", ["pending", "running", "paused"])
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  if (snap.empty) return null;
  return snap.docs[0].data() as AdminJob;
}
