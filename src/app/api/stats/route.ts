import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { verifyIdToken, authErrorResponse } from "@/lib/auth/admin-guard";

export async function GET(req: NextRequest) {
  try {
    const token = await verifyIdToken(req);
    const uid   = token.uid;

    const [subjectsSnap, topicsSnap, questionsSnap, userSnap] = await Promise.all([
      adminDb.collection("subjects").count().get(),
      adminDb.collection("topics").count().get(),
      adminDb.collection("questions").count().get(),
      adminDb.collection("users").doc(uid).get(),
    ]);

    const totalSubjects  = subjectsSnap.data().count;
    const totalTopics    = topicsSnap.data().count;
    const totalQuestions = questionsSnap.data().count;

    const userProfile = userSnap.data();

    return NextResponse.json({
      totalSubjects,
      totalTopics,
      totalQuestions,
      userProgress: {
        viewed:     userProfile?.viewedCount     ?? 0,
        mastered:   userProfile?.masteredCount   ?? 0,
        bookmarked: userProfile?.bookmarkedCount ?? 0,
        percent:    userProfile?.progressPercent ?? 0,
        lastStudiedSubjectId: userProfile?.lastStudiedSubjectId ?? null,
      },
    });
  } catch (err) {
    return authErrorResponse(err);
  }
}
