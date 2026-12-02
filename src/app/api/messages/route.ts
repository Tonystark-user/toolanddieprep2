// GET & POST /api/messages  –  User <-> Admin comment & message threads
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isAdminEmail } from "@/lib/auth/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import type { MessageThread } from "@/lib/schemas";

const CreateMessageSchema = z.object({
  authorName:  z.string().trim().max(80).optional(),
  subjectName: z.string().trim().max(100).optional(),
  text:        z.string().trim().min(1, "Message cannot be empty").max(2000),
});

async function tryGetCaller(req: NextRequest): Promise<{ uid?: string; name?: string; isAdmin: boolean }> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return { isAdmin: false };
  try {
    const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
    const email = decoded.email ?? "";
    const name = decoded.name || email.split("@")[0] || "User";
    return {
      uid:     decoded.uid,
      name,
      isAdmin: decoded.admin === true || isAdminEmail(email, decoded.email_verified),
    };
  } catch {
    return { isAdmin: false };
  }
}

export async function GET() {
  try {
    const snap = await adminDb
      .collection("messages")
      .orderBy("updatedAt", "desc")
      .limit(100)
      .get();

    const messages = snap.docs.map((d) => ({ id: d.id, ...d.data() } as MessageThread));
    return NextResponse.json({ messages });
  } catch (err) {
    console.error("GET /api/messages", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  let body: z.infer<typeof CreateMessageSchema>;
  try {
    body = CreateMessageSchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof z.ZodError ? err.issues[0]?.message : "Invalid message" },
      { status: 400 },
    );
  }

  try {
    const caller = await tryGetCaller(req);
    const now = Date.now();
    const ref = adminDb.collection("messages").doc();
    const thread: MessageThread = {
      id:          ref.id,
      authorName:  body.authorName || caller.name || "Student",
      ...(caller.uid ? { authorUid: caller.uid } : {}),
      isAdmin:     caller.isAdmin,
      subjectName: body.subjectName || "General",
      text:        body.text,
      replies:     [],
      createdAt:   now,
      updatedAt:   now,
    };

    await ref.set(thread);
    return NextResponse.json({ message: thread }, { status: 201 });
  } catch (err) {
    console.error("POST /api/messages", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
