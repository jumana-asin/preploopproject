import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, followUp, interviewQuestions, interviewSessions } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { evaluateAnswerSmart } from "@/lib/ai-service";
import { ValidationError, fail, isUuid, notFoundJson, readJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const body = await readJson<{ followUpId?: string; answer?: string; answerSeconds?: number }>(request);
    const answer = (body.answer ?? "").trim();
    if (!body.followUpId) return fail("A follow-up is required.", {}, 422);
    if (answer.length < 8) return fail("Write at least a full sentence.", { answer: "Answer is too short." }, 422);

    const sessionRows = await db
      .select()
      .from(interviewSessions)
      .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
      .limit(1);
    const session = sessionRows[0];
    if (!session) return fail("Session not found.", {}, 404);
    if (session.status === "completed") return fail("This interview is already completed.", {}, 409);

    const rows = await db
      .select({ followUp: followUp, evaluation: evaluations, question: interviewQuestions })
      .from(followUp)
      .innerJoin(evaluations, eq(evaluations.id, followUp.evaluationId))
      .innerJoin(interviewQuestions, eq(interviewQuestions.id, evaluations.questionId))
      .where(and(eq(followUp.id, body.followUpId), eq(followUp.sessionId, id)))
      .limit(1);
    const row = rows[0];
    if (!row) return fail("Follow-up not found.", {}, 404);

    const { evaluation: result, meta } = await evaluateAnswerSmart({
      question: {
        text: row.followUp.question,
        category: row.question.category,
        difficulty: row.question.difficulty,
        expectedPoints: [
          "a direct answer to the follow-up question",
          "specific evidence from their own experience",
          "a stated trade-off or constraint",
          "a measurable or verifiable outcome",
        ],
      },
      answer,
      role: session.role,
    });

    const updated = await db
      .update(followUp)
      .set({
        answer,
        answerSeconds: Math.min(3600, Math.max(0, Math.round(Number(body.answerSeconds ?? 0)))),
        score: result.overall,
        summary: result.summary,
        strengths: result.strengths,
        improvements: result.improvements,
        provider: meta.provider,
      })
      .where(eq(followUp.id, row.followUp.id))
      .returning();

    return Response.json({
      followUp: updated[0],
      evaluation: {
        overall: result.overall,
        relevance: result.relevance,
        clarity: result.clarity,
        depth: result.depth,
        structure: result.structure,
        summary: result.summary,
        strengths: result.strengths,
        improvements: result.improvements,
        modelAnswer: result.modelAnswer,
      },
      provider: meta.provider,
    });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[follow-up] unexpected:", error);
    return fail("The coach could not score that follow-up. Please try again.", {}, 500);
  }
}
