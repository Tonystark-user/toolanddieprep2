// DELETE /api/admin/messages/[messageId]  –  Admin delete of a message thread
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { adminDb } from "@/lib/firebase/admin";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ messageId: string }> },
) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { messageId } = await params;
  try {
    await adminDb.collection("messages").doc(messageId).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/messages/[messageId]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
