// GET /api/documents  –  Public list of directly uploaded study documents
// Supports optional ?subjectId=... filter.
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import type { StudyDocument } from "@/lib/schemas";

export async function GET(req: NextRequest) {
  const subjectId = req.nextUrl.searchParams.get("subjectId")?.trim();

  try {
    const snap = await adminDb
      .collection("studyDocuments")
      .orderBy("createdAt", "desc")
      .get();

    let documents = snap.docs.map((d) => {
      const data = d.data() as StudyDocument;
      return {
        id:        d.id,
        title:     data.title,
        filename:  data.filename,
        category:  data.category,
        subjectId: data.subjectId ?? null,
        fileType:  data.fileType,
        fileSize:  data.fileSize,
        pageCount: data.pageCount,
        preview:   data.preview,
        truncated: data.truncated ?? false,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });

    if (subjectId) {
      documents = documents.filter((doc) => doc.subjectId === subjectId);
    }

    return NextResponse.json({ documents });
  } catch (err) {
    console.error("GET /api/documents", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
