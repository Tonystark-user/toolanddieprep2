// POST /api/admin/subjects  –  Create a new subject directly (no AI required)
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { adminDb } from "@/lib/firebase/admin";
import type { Subject } from "@/lib/schemas";

const CreateSubjectSchema = z.object({
  name:        z.string().trim().min(1, "Subject name is required").max(100),
  description: z.string().trim().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (err) {
    return authErrorResponse(err);
  }

  let body: z.infer<typeof CreateSubjectSchema>;
  try {
    body = CreateSubjectSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof z.ZodError ? err.issues[0]?.message : "Invalid request" },
      { status: 400 },
    );
  }

  try {
    // Check for existing subject with same name (case-insensitive)
    const existingSnap = await adminDb.collection("subjects").get();
    const duplicate = existingSnap.docs.find(
      (d) => ((d.data() as Subject).name ?? "").toLowerCase() === body.name.toLowerCase(),
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Subject "${body.name}" already exists.` },
        { status: 409 },
      );
    }

    const now = Date.now();
    const ref = adminDb.collection("subjects").doc();
    const subject: Subject = {
      id:            ref.id,
      name:          body.name,
      description:   body.description || `Study materials and notes for ${body.name}.`,
      topicCount:    0,
      questionCount: 0,
      createdAt:     now,
      updatedAt:     now,
    };

    await ref.set(subject);
    return NextResponse.json({ subject }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/subjects", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
