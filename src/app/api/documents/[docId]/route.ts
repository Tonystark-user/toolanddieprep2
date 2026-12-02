// GET /api/documents/[docId]  –  Public full document with extracted pages
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import type { StudyDocument } from "@/lib/schemas";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ docId: string }> },
) {
  const { docId } = await params;

  try {
    const snap = await adminDb.collection("studyDocuments").doc(docId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    const document = { id: snap.id, ...snap.data() } as StudyDocument;
    return NextResponse.json({ document });
  } catch (err) {
    console.error("GET /api/documents/[docId]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
