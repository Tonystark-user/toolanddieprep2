// ─────────────────────────────────────────────────────────────────────────────
// Review Queue API  –  GET + PATCH for draftQuestions
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse }      from "next/server";
import { requireAdmin, authErrorResponse } from "@/lib/auth/admin-guard";
import { rateLimit }                      from "@/lib/rate-limit";
import { adminDb }                        from "@/lib/firebase/admin";

// GET /api/admin/review  –  List draft questions with optional status filter
export async function GET(req: NextRequest) {
  const limited = rateLimit(req, { limit: 30, windowMs: 60_000 });
  if (limited) return limited;
  try { await requireAdmin(req); } catch (e) { return authErrorResponse(e); }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status"); // "pending_review"|"approved"|"rejected"|"draft"
  const page   = parseInt(searchParams.get("page") ?? "1", 10);
  const limit  = parseInt(searchParams.get("limit") ?? "20", 10);

  let query = adminDb.collection("draftQuestions").orderBy("createdAt", "desc");
  if (status) {
    query = query.where("status", "==", status) as typeof query;
  }

  // Count totals
  const [totalSnap, pendingSnap, approvedSnap, rejectedSnap] = await Promise.all([
    adminDb.collection("draftQuestions").count().get(),
    adminDb.collection("draftQuestions").where("status", "==", "pending_review").count().get(),
    adminDb.collection("draftQuestions").where("status", "==", "approved").count().get(),
    adminDb.collection("draftQuestions").where("status", "==", "rejected").count().get(),
  ]);

  const offset = (page - 1) * limit;
  const snap   = await query.offset(offset).limit(limit).get();
  const docs   = snap.docs.map((d) => d.data());

  return NextResponse.json({
    questions: docs,
    total:     totalSnap.data().count,
    pending:   pendingSnap.data().count,
    approved:  approvedSnap.data().count,
    rejected:  rejectedSnap.data().count,
    page,
    hasMore:   docs.length === limit,
  });
}

