// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/admin/review/[draftId]  –  approve / reject / update a draft
// DELETE /api/admin/review/[draftId]  –  permanently delete
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }      from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                      from "@/lib/rate-limit";
import { adminDb }                        from "@/lib/firebase/admin";
import { ReviewActionSchema, DraftQuestionSchema } from "@/lib/schemas";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ draftId: string }> }
) {
  const limited = rateLimit(req, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;
  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  const { draftId } = await params;

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = ReviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
  }

  const docRef = adminDb.collection("draftQuestions").doc(draftId);
  const snap   = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Draft not found" }, { status: 404 });
  }

  const existing = snap.data() as Record<string, unknown>;
  const { action, reviewNotes, patch } = parsed.data;

  let newStatus: string;
  if (action === "approve")  newStatus = "approved";
  else if (action === "reject") newStatus = "rejected";
  else newStatus = existing.status as string; // "update" keeps current status

  // Validate the merged doc if updating
  if (action === "update" && patch) {
    const merged = { ...existing, ...patch };
    const validation = DraftQuestionSchema.safeParse(merged);
    if (!validation.success) {
      return NextResponse.json({ error: "Invalid patch", details: validation.error.flatten() }, { status: 400 });
    }
  }

  const update: Record<string, unknown> = {
    status:    newStatus,
    updatedAt: Date.now(),
    ...(reviewNotes !== undefined ? { reviewNotes } : {}),
    ...(patch ?? {}),
  };

  await docRef.update(update);

  return NextResponse.json({ ok: true, draftId, status: newStatus });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ draftId: string }> }
) {
  const limited = rateLimit(req, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;
  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  const { draftId } = await params;
  const docRef = adminDb.collection("draftQuestions").doc(draftId);
  const snap   = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Draft not found" }, { status: 404 });
  }

  await docRef.delete();
  return NextResponse.json({ ok: true });
}

