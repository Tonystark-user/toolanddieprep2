// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/direct-upload
// Accepts FormData with one or more PDF/DOCX/TXT files, extracts raw text
// page-by-page (no AI summarization), and publishes directly to Firestore
// under the selected (or newly created) subject.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import { adminDb } from "@/lib/firebase/admin";
import { extractDirectDocument } from "@/lib/pipeline/direct-extract";
import type { StudyDocument, Subject } from "@/lib/schemas";

const MAX_FILE_BYTES = 50 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const rawFiles = formData.getAll("files").filter((v): v is File => v instanceof File);
  if (rawFiles.length === 0) {
    return NextResponse.json({ error: "Please select at least one file." }, { status: 400 });
  }

  const requestedSubjectId = (formData.get("subjectId") as string | null)?.trim() || "";
  const newSubjectName     = (formData.get("newSubjectName") as string | null)?.trim() || "";
  const fallbackCategory   = (formData.get("category") as string | null)?.trim() || "General";
  const customTitle        = (formData.get("title") as string | null)?.trim() || undefined;

  let resolvedSubjectId: string | undefined;
  let resolvedCategory = fallbackCategory;

  // Resolve existing subject or create a new one if requested
  if (newSubjectName) {
    const existingSnap = await adminDb.collection("subjects").get();
    const match = existingSnap.docs.find(
      (d) => ((d.data() as Subject).name ?? "").toLowerCase() === newSubjectName.toLowerCase(),
    );
    if (match) {
      resolvedSubjectId = match.id;
      resolvedCategory = (match.data() as Subject).name;
    } else {
      const now = Date.now();
      const subRef = adminDb.collection("subjects").doc();
      const newSub: Subject = {
        id:            subRef.id,
        name:          newSubjectName,
        description:   `Study materials and notes for ${newSubjectName}.`,
        topicCount:    0,
        questionCount: 0,
        createdAt:     now,
        updatedAt:     now,
      };
      await subRef.set(newSub);
      resolvedSubjectId = subRef.id;
      resolvedCategory = newSub.name;
    }
  } else if (requestedSubjectId) {
    const subSnap = await adminDb.collection("subjects").doc(requestedSubjectId).get();
    if (!subSnap.exists) {
      return NextResponse.json({ error: "Selected subject not found." }, { status: 404 });
    }
    const subData = subSnap.data() as Subject;
    resolvedSubjectId = subSnap.id;
    resolvedCategory = subData.name;
  }

  const created: Omit<StudyDocument, "pages">[] = [];
  const errors: Array<{ filename: string; error: string }> = [];

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    if (file.size > MAX_FILE_BYTES) {
      errors.push({ filename: file.name, error: "File exceeds 50 MB limit." });
      continue;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const extracted = await extractDirectDocument(
      buffer,
      file.name,
      rawFiles.length === 1 ? customTitle : undefined,
    );

    if (!extracted.ok) {
      errors.push({ filename: file.name, error: extracted.error });
      continue;
    }

    const now = Date.now();
    const ref = adminDb.collection("studyDocuments").doc();
    const docData: StudyDocument = {
      id:        ref.id,
      title:     extracted.title,
      filename:  extracted.filename,
      category:  resolvedCategory,
      ...(resolvedSubjectId ? { subjectId: resolvedSubjectId } : {}),
      fileType:  extracted.fileType,
      fileSize:  file.size,
      pageCount: extracted.pageCount,
      preview:   extracted.preview,
      truncated: extracted.truncated,
      pages:     extracted.pages,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(docData);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { pages: _pages, ...summary } = docData;
    created.push(summary);
  }

  if (created.length === 0 && errors.length > 0) {
    return NextResponse.json(
      { error: errors[0].error, errors },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      documents: created,
      errors,
      subjectId: resolvedSubjectId ?? null,
      category:  resolvedCategory,
    },
    { status: 201 },
  );
}
