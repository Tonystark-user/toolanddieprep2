// ─────────────────────────────────────────────────────────────────────────────
// PATCH & DELETE /api/admin/subjects/[subjectId]
// Allows admin to update a subject's name, description, and uploaded HTML file.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { adminDb } from "@/lib/firebase/admin";

const UpdateSubjectSchema = z.object({
  name:         z.string().trim().min(1, "Subject name is required").max(120).optional(),
  description:  z.string().trim().max(500).optional(),
  htmlContent:  z.string().optional(),
  htmlFilename: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ subjectId: string }> },
) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { subjectId } = await params;

  let body: z.infer<typeof UpdateSubjectSchema>;
  try {
    body = UpdateSubjectSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof z.ZodError ? err.issues[0]?.message : "Invalid request" },
      { status: 400 },
    );
  }

  try {
    const ref = adminDb.collection("subjects").doc(subjectId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (body.name !== undefined) patch.name = body.name;
    if (body.description !== undefined) patch.description = body.description;
    if (body.htmlContent !== undefined) patch.htmlContent = body.htmlContent;
    if (body.htmlFilename !== undefined) patch.htmlFilename = body.htmlFilename;

    await ref.update(patch);
    const updated = await ref.get();
    return NextResponse.json({ subject: { id: updated.id, ...updated.data() } });
  } catch (err) {
    console.error("PATCH /api/admin/subjects/[subjectId]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ subjectId: string }> },
) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  const { subjectId } = await params;
  try {
    await adminDb.collection("subjects").doc(subjectId).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/subjects/[subjectId]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
