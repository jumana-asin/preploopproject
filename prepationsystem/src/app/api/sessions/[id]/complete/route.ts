import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, interviewQuestions, interviewSessions } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { clamp } from "@/lib/format";
import { isUuid, notFoundJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  const sessionRows = await db
    .select()
    .from(interviewSessions)
    .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
    .limit(1);
  const session = sessionRows[0];
  if (!session) return Response.json({ error: "Session not found." }, { status: 404 });

  const rows = await db
    .select({ questionId: interviewQuestions.id, evaluation: evaluations })
    .from(interviewQuestions)
    .leftJoin(evaluations, eq(evaluations.questionId, interviewQuestions.id))
    .where(eq(interviewQuestions.sessionId, id));

  const scores = rows
    .map((row) => row.evaluation?.overall)
    .filter((score): score is number => typeof score === "number");

  if (!scores.length) {
    return Response.json({ error: "Answer at least one question before finishing." }, { status: 400 });
  }

  const overall = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  const coverage = scores.length / rows.length;
  const readinessScore = clamp(overall * 0.88 + coverage * 12);

  const updated = await db
    .update(interviewSessions)
    .set({
      status: "completed",
      overallScore: overall,
      readinessScore,
      completedAt: new Date(),
    })
    .where(eq(interviewSessions.id, id))
    .returning();

  return Response.json({ session: updated[0], overall });
}
