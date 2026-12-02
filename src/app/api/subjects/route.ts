import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import type { Subject } from "@/lib/schemas";

export async function GET() {
  try {
    const snap = await adminDb.collection("subjects").orderBy("name", "asc").get();
    const subjects = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Subject));
    return NextResponse.json(
      { subjects },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/subjects", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
