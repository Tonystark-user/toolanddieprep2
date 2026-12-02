// DELETE /api/admin/documents/[docId]  –  Admin delete of a study document
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { adminDb } from "@/lib/firebase/admin";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ docId: string }> },
) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { docId } = await params;
  try {
    await adminDb.collection("studyDocuments").doc(docId).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/documents/[docId]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
