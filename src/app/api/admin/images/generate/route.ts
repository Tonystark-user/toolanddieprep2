// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/images/generate  –  On-demand diagram generation
// Called per question by admin clicking "Generate Image"
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }      from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                      from "@/lib/rate-limit";
import { adminDb }                        from "@/lib/firebase/admin";
import { generateDiagram }                from "@/lib/pipeline/image-gen";
import { z }                              from "zod";

const BodySchema = z.object({
  draftId:       z.string().min(1),
  diagramPrompt: z.string().min(5).max(500),
});

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
  }

  const { draftId, diagramPrompt } = parsed.data;

  const snap = await adminDb.collection("draftQuestions").doc(draftId).get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Draft question not found" }, { status: 404 });
  }

  const result = await generateDiagram(draftId, diagramPrompt);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, isConfigError: result.isConfigError },
      { status: result.isConfigError ? 503 : 500 }
    );
  }

  // Save the diagram URL + prompt to the draft
  await adminDb.collection("draftQuestions").doc(draftId).update({
    diagramUrl:    result.imageUrl,
    diagramPrompt: diagramPrompt,
    updatedAt:     Date.now(),
  });

  return NextResponse.json({ ok: true, imageUrl: result.imageUrl, storagePath: result.storagePath });
}

// DELETE /api/admin/images/generate?draftId=xxx  –  discard diagram
export async function DELETE(req: NextRequest) {
  const limited = rateLimit(req, { limit: 10, windowMs: 60_000 });
  if (limited) return limited;
  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  const draftId = new URL(req.url).searchParams.get("draftId");
  if (!draftId) return NextResponse.json({ error: "draftId required" }, { status: 400 });

  await adminDb.collection("draftQuestions").doc(draftId).update({
    diagramUrl:    null,
    diagramPrompt: null,
    updatedAt:     Date.now(),
  });

  return NextResponse.json({ ok: true });
}

