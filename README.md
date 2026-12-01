# ToolDiePrep

Interview preparation platform for **Tool & Die**, **Tool Design**, and **Manufacturing Engineering** candidates.
Built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Firebase (Auth, Firestore, Storage, Admin SDK)**, **Google Gemini API**, and **Zod**.

---

## Architecture & Data Model

- **Dynamic Hierarchy:** All learning content is stored in Firestore (`subjects` → `topics` → `questions`). No hardcoded subjects or questions.
- **Server-Only Secrets:** `GEMINI_API_KEY`, `FIREBASE_ADMIN_*`, and `ADMIN_EMAILS` never use `NEXT_PUBLIC_` and never enter the client bundle.
- **Chunked Job Queue:** Long-running ingestion/AI tasks (`pass0`, `pass1`, `pass2`) run step-by-step via `adminJobs` in Firestore so each API call finishes well under Vercel's function timeout.
- **Admin Authorization:** Verified server-side via Firebase ID token + `ADMIN_EMAILS` allowlist on every `/api/admin/*` route, plus custom claims `{ admin: true }` for Firestore/Storage rules.

---

## 1. Local Development Setup

### Prerequisites
- Node.js 20+ (tested on Node 26)
- A Firebase project (Auth Email/Password enabled, Cloud Firestore, Cloud Storage)
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)

### Steps

```bash
npm install --legacy-peer-deps
cp .env.local.example .env.local
```

Fill in `.env.local`:
1. **Firebase Client SDK (`NEXT_PUBLIC_FIREBASE_*`)**: Firebase Console → Project Settings → Your apps → Web app.
2. **Firebase Admin SDK (`FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON`)**: Firebase Console → Project Settings → Service Accounts → Generate new private key (paste as single-line JSON).
3. **Gemini API (`GEMINI_API_KEY`)**: From Google AI Studio.
4. **Admin Allowlist (`ADMIN_EMAILS`)**: Comma-separated email addresses allowed to access `/admin`.
5. **Pipeline tuning**: `GEMINI_TEXT_MODEL=gemini-2.5-flash`, `GEMINI_IMAGE_MODEL=imagen-3.0-generate-002` (optional; requires Vertex AI), `TARGET_QUESTION_COUNT=40`.

Run locally:

```bash
npm run dev
# Open http://localhost:3000
```

---

## 2. Deploy Firebase Security Rules & Indexes

```bash
npm install -g firebase-tools
firebase login
firebase use <your-firebase-project-id>
firebase deploy --only firestore:rules,firestore:indexes,storage
```

> **Note:** On first admin login, `GET /api/auth/me` stamps `{ admin: true }` custom claims on the Firebase user so `firestore.rules` and `storage.rules` allow admin writes. Sign out and back in once (or refresh token) after being added to `ADMIN_EMAILS` so the new claim is included in your ID token.

---

## 3. Vercel Deployment

The GitHub repository root contains the complete Next.js application. Do not commit `.env.local` or any Firebase credential JSON.

1. In Vercel, import the GitHub repository. Leave the Root Directory blank or set it to `.`.
2. Leave Framework Preset as **Next.js**, Build Command as `npm run build`, and Install Command as `npm ci` (Vercel can detect these automatically).
3. Copy values from your private `.env.local` into **Project Settings → Environment Variables**. Add them for **Production**, **Preview**, and **Development** as appropriate. Never commit a real `.env*` file, Firebase service-account JSON, or Gemini key.
4. Set `MAX_JOB_STEP_SECONDS=8` on Vercel Hobby (10s limit) or `50` on Vercel Pro (60s limit).
5. Deploy from the repository root. `.vercelignore` provides an extra local-secret safeguard.

---

## 4. Verification & Test Suite

Run unit tests and typecheck:

```bash
npm run typecheck
node --experimental-strip-types --test src/lib/__tests__/pipeline.test.ts
```

### Manual / E2E Test Checklist
- [ ] **User Auth:** Register, login, logout, forgot password, persistent session.
- [ ] **Admin Authorization:** Admin user accesses `/admin`; non-admin redirected to `/`.
- [ ] **Unauthorized API Access:** `GET /api/admin/ping` and `POST /api/admin/publish` return `401` without token and `403` for non-admin token.
- [ ] **Folder Upload:** `webkitdirectory` preserves paths, auto-detects `Semester-I`..`Semester-VI` + standalone files, validates size/type.
- [ ] **Pass 0 Processing:** Extracts `.pdf`/`.docx`/`.txt`, strips headers/footers/page numbers, deduplicates SHA-256, reports empty/scanned/corrupted/protected files.
- [ ] **Pass 1 Duplicate Merging:** Merges duplicate topics across semesters into one master outline.
- [ ] **Pass 2 Question Generation:** Generates `TARGET_QUESTION_COUNT` total balanced questions; handles invalid JSON with retry.
- [ ] **Review Queue:** Edit fields, approve/reject/delete, view status counters.
- [ ] **Image Generation:** On-demand "Generate Diagram" per question (or clear config error if `GEMINI_IMAGE_MODEL` is unset).
- [ ] **Publishing:** Approved drafts publish atomically to `questions`, updating `subjects` and `topics` counts.
- [ ] **Bookmarks & Mastered:** Toggle on Q&A cards, verify on `/bookmarks` and `/mastered`.
- [ ] **Mobile Layout:** Responsive sidebar drawer and collapsible filter panel on small viewports.

