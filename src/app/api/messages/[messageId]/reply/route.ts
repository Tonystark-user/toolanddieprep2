// POST /api/messages/[messageId]/reply  –  Reply inside a message thread
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isAdminEmail } from "@/lib/auth/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import type { MessageReply } from "@/lib/schemas";

const ReplySchema = z.object({
  authorName: z.string().trim().max(80).optional(),
  text:       z.string().trim().min(1, "Reply cannot be empty").max(2000),
});

async function tryGetCaller(req: NextRequest): Promise<{ name?: string; isAdmin: boolean }> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return { isAdmin: false };
  try {
    const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
    const email = decoded.email ?? "";
    return {
      name:    decoded.name || email.split("@")[0] || "User",
      isAdmin: decoded.admin === true || isAdminEmail(email, decoded.email_verified),
    };
  } catch {
    return { isAdmin: false };
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ messageId: string }> },
) {
  const limited = rateLimit(req, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { messageId } = await params;

  let body: z.infer<typeof ReplySchema>;
  try {
    body = ReplySchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof z.ZodError ? err.issues[0]?.message : "Invalid reply" },
      { status: 400 },
    );
  }

  try {
    const ref = adminDb.collection("messages").doc(messageId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const caller = await tryGetCaller(req);
    const now = Date.now();
    const reply: MessageReply = {
      id:         Math.random().toString(36).slice(2, 10),
      authorName: caller.isAdmin ? "Admin" : (body.authorName || caller.name || "Student"),
      isAdmin:    caller.isAdmin,
      text:       body.text,
      createdAt:  now,
    };

    await ref.update({
      replies:   FieldValue.arrayUnion(reply),
      updatedAt: now,
    });

    return NextResponse.json({ reply }, { status: 201 });
  } catch (err) {
    console.error("POST /api/messages/[messageId]/reply", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
