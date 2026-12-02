import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyIdToken, authErrorResponse } from "@/lib/auth/admin-guard";
import type { Subject } from "@/lib/schemas";

export async function GET(req: NextRequest) {
  try {
    await verifyIdToken(req);
  } catch (err) {
    return authErrorResponse(err);
  }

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
