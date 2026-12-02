import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import type { Topic } from "@/lib/schemas";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const subjectId = searchParams.get("subjectId");

  if (!subjectId) {
    return NextResponse.json({ error: "subjectId is required" }, { status: 400 });
  }

  try {
    const snap = await adminDb
      .collection("topics")
      .where("subjectId", "==", subjectId)
      .orderBy("name", "asc")
      .get();
    const topics = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Topic));
    return NextResponse.json({ topics });
  } catch (err) {
    console.error("GET /api/topics", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
