// ─────────────────────────────────────────────────────────────────────────────
// Firebase Admin SDK  –  SERVER-SIDE ONLY
// Never import this file from client components or NEXT_PUBLIC_ paths.
// ─────────────────────────────────────────────────────────────────────────────
import { cert, getApps, initializeApp, App } from "firebase-admin/app";
import { getAuth }      from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage }   from "firebase-admin/storage";

function buildCredential() {
  // Option A: full JSON blob (recommended for Vercel)
  const json = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;
  if (json) {
    const parsed = JSON.parse(json);
    return cert(parsed);
  }

  // Option B: individual fields
  const projectId   = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey  = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin: set FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON or the " +
      "FIREBASE_ADMIN_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY triplet."
    );
  }

  return cert({ projectId, clientEmail, privateKey });
}

function getAdminApp(): App {
  if (getApps().length) return getApps()[0];
  return initializeApp({
    credential: buildCredential(),
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
}

export const adminAuth = new Proxy({} as ReturnType<typeof getAuth>, {
  get(_t, prop) { return Reflect.get(getAuth(getAdminApp()), prop); },
});
export const adminDb = new Proxy({} as ReturnType<typeof getFirestore>, {
  get(_t, prop) { return Reflect.get(getFirestore(getAdminApp()), prop); },
});
export const adminStorage = new Proxy({} as ReturnType<typeof getStorage>, {
  get(_t, prop) { return Reflect.get(getStorage(getAdminApp()), prop); },
});

