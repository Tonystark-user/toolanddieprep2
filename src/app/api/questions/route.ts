import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import type { Question } from "@/lib/schemas";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const { searchParams } = req.nextUrl;
    const subjectId  = searchParams.get("subjectId")  ?? undefined;
    const topicId    = searchParams.get("topicId")    ?? undefined;
    const subtopic   = searchParams.get("subtopic")   ?? undefined;
    const difficulty = searchParams.get("difficulty") ?? undefined;
    const role       = searchParams.get("role")       ?? undefined;
    const search     = searchParams.get("search")     ?? undefined;
    const page       = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize   = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)));

    let q = adminDb.collection("questions") as FirebaseFirestore.Query;

    if (subjectId)  q = q.where("subjectId",  "==", subjectId);
    if (topicId)    q = q.where("topicId",    "==", topicId);
    if (subtopic)   q = q.where("subtopic",   "==", subtopic);
    if (difficulty) q = q.where("difficulty", "==", difficulty);
    if (role)       q = q.where("roles",      "array-contains", role);

    q = q.orderBy("createdAt", "desc");

    // Fetch a window for pagination
    const offset = (page - 1) * pageSize;
    const snap   = await q.offset(offset).limit(pageSize + 1).get();

    let docs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Question));

    // Client-side text search (simple, good enough for small collections)
    if (search) {
      const term = search.toLowerCase();
      docs = docs.filter((q) =>
        q.question.toLowerCase().includes(term) ||
        q.answer.some((a) => a.toLowerCase().includes(term)) ||
        q.keyTip.toLowerCase().includes(term)
      );
    }

    const hasMore = docs.length > pageSize;
    if (hasMore) docs.pop();

    return NextResponse.json({ questions: docs, total: docs.length, hasMore });
  } catch (err) {
    console.error("GET /api/questions", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
