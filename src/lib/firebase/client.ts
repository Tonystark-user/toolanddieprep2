// ─────────────────────────────────────────────────────────────────────────────
// Firebase Client SDK initialisation
// All values come from NEXT_PUBLIC_* env vars (safe to expose to the browser).
// Guarded for SSR/static build when .env.local is not yet populated.
// ─────────────────────────────────────────────────────────────────────────────
import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth }           from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let app:     FirebaseApp     | undefined;
let auth:    Auth            = undefined as unknown as Auth;
let db:      Firestore       = undefined as unknown as Firestore;
let storage: FirebaseStorage = undefined as unknown as FirebaseStorage;

if (typeof window !== "undefined" || firebaseConfig.apiKey) {
  app     = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth    = getAuth(app);
  db      = getFirestore(app);
  storage = getStorage(app);
}

export { auth, db, storage };
