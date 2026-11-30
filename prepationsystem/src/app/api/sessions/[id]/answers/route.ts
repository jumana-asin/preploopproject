import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, followUp, interviewQuestions, interviewSessions, resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { evaluateAnswerSmart, generateFollowUpSmart } from "@/lib/ai-service";
import { ValidationError, fail, isUuid, notFoundJson, readJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const body = await readJson<{ questionId?: string; answer?: string; answerSeconds?: number }>(request);
    const answer = (body.answer ?? "").trim();
    if (!body.questionId) return fail("A question is required.", { questionId: "Missing question." }, 422);
    if (answer.length < 8) {
      return fail("Write at least a full sentence before submitting.", { answer: "Answer is too short." }, 422);
    }
    if (answer.length > 8000) {
      return fail("Please keep your answer under 8000 characters.", { answer: "Answer is too long." }, 422);
    }

    const sessionRows = await db
      .select()
      .from(interviewSessions)
      .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
      .limit(1);
    const session = sessionRows[0];
    if (!session) return fail("Session not found.", {}, 404);
    if (session.status === "completed") return fail("This interview is already completed.", {}, 409);

    const questionRows = await db
      .select()
      .from(interviewQuestions)
      .where(and(eq(interviewQuestions.id, body.questionId), eq(interviewQuestions.sessionId, id)))
      .limit(1);
    const question = questionRows[0];
    if (!question) return fail("Question not found in this interview.", {}, 404);

    let resumeText: string | null = null;
    if (session.resumeId) {
      const rows = await db
        .select({ content: resumes.content })
        .from(resumes)
        .where(eq(resumes.id, session.resumeId))
        .limit(1);
      resumeText = rows[0]?.content ?? null;
    }

    const { evaluation: result, meta } = await evaluateAnswerSmart({
      question: {
        text: question.text,
        category: question.category,
        difficulty: question.difficulty,
        expectedPoints: question.expectedPoints ?? [],
      },
      answer,
      role: session.role,
      resumeText,
    });

    const answeredAt = new Date();
    const answerSeconds = Math.min(3600, Math.max(0, Math.round(Number(body.answerSeconds ?? 0))));

    await db
      .update(interviewQuestions)
      .set({ userAnswer: answer, answeredAt, answerSeconds })
      .where(eq(interviewQuestions.id, question.id));

    const existing = await db
      .select({ id: evaluations.id })
      .from(evaluations)
      .where(eq(evaluations.questionId, question.id))
      .limit(1);

    const payload = {
      questionId: question.id,
      sessionId: session.id,
      overall: result.overall,
      relevance: result.relevance,
      clarity: result.clarity,
      depth: result.depth,
      structure: result.structure,
      summary: result.summary,
      strengths: result.strengths,
      improvements: result.improvements,
      modelAnswer: result.modelAnswer,
      keywordsHit: result.keywordsHit,
      keywordsMissing: result.keywordsMissing,
      provider: meta.provider,
      model: meta.model,
      createdAt: answeredAt,
    };

    let evaluationRow;
    if (existing[0]) {
      const updated = await db
        .update(evaluations)
        .set(payload)
        .where(eq(evaluations.id, existing[0].id))
        .returning();
      evaluationRow = updated[0];
      // A revised answer invalidates any previous follow-up for that evaluation.
      await db.delete(followUp).where(eq(followUp.evaluationId, evaluationRow.id));
    } else {
      const inserted = await db.insert(evaluations).values(payload).returning();
      evaluationRow = inserted[0];
    }

    const followUpResult = await generateFollowUpSmart({
      question: question.text,
      answer,
      category: question.category,
      role: session.role,
      score: result.overall,
    });

    const followUpRows = await db
      .insert(followUp)
      .values({
        evaluationId: evaluationRow.id,
        sessionId: session.id,
        question: followUpResult.question,
        provider: followUpResult.meta.provider,
      })
      .returning();

    return Response.json({
      evaluation: evaluationRow,
      followUp: followUpRows[0],
      question: { ...question, userAnswer: answer, answeredAt, answerSeconds },
      provider: meta.provider,
      model: meta.model,
    });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[answers] unexpected:", error);
    return fail("The coach could not score that answer. Please try again.", {}, 500);
  }
}
