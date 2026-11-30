import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { interviewQuestions, interviewSessions, jobDescriptions, resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { generateQuestionsSmart } from "@/lib/ai-service";
import { DIFFICULTIES, INTERVIEW_TYPES, type Difficulty, type InterviewType } from "@/lib/format";
import { getSessionSummaries } from "@/lib/queries";
import { fail, intInRange, oneOf, readJson, text, ValidationError } from "@/lib/validate";
import { aiStatus } from "@/lib/ai";

export async function GET() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const sessions = await getSessionSummaries(user.id);
  return Response.json({ sessions });
}

type Body = {
  role?: string;
  title?: string;
  interviewType?: string;
  difficulty?: string;
  questionCount?: number;
  resumeId?: string | null;
  jobDescriptionId?: string | null;
  focusAreas?: string[];
};

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  try {
    const body = await readJson<Body>(request);

    const role = text(body.role, 120) || user.targetRole;
    const interviewType = oneOf<InterviewType>(body.interviewType, INTERVIEW_TYPES, "mixed");
    const difficulty = oneOf<Difficulty>(body.difficulty, DIFFICULTIES, "medium");
    const questionCount = intInRange(body.questionCount, 3, 10, 5);
    const focusAreas = Array.isArray(body.focusAreas)
      ? body.focusAreas.map((entry) => text(entry, 60)).filter(Boolean).slice(0, 5)
      : [];

    let resumeId: string | null = null;
    let skills: string[] = [];
    let resumeText: string | null = null;
    if (body.resumeId) {
      const rows = await db
        .select()
        .from(resumes)
        .where(and(eq(resumes.id, body.resumeId), eq(resumes.userId, user.id)))
        .limit(1);
      if (!rows[0]) return fail("That resume could not be found.", {}, 404);
      resumeId = rows[0].id;
      skills = rows[0].skills ?? [];
      resumeText = rows[0].content;
    }

    let jobDescriptionId: string | null = null;
    let jobText: string | null = null;
    if (body.jobDescriptionId) {
      const rows = await db
        .select()
        .from(jobDescriptions)
        .where(and(eq(jobDescriptions.id, body.jobDescriptionId), eq(jobDescriptions.userId, user.id)))
        .limit(1);
      if (!rows[0]) return fail("That job description could not be found.", {}, 404);
      jobDescriptionId = rows[0].id;
      jobText = rows[0].content;
      skills = Array.from(new Set([...skills, ...(rows[0].analysis?.mustHaveSkills ?? [])]));
    }

    const { questions, meta } = await generateQuestionsSmart({
      role,
      interviewType,
      difficulty,
      count: questionCount,
      skills,
      resumeText,
      jobDescription: jobText,
      focusAreas,
      seed: `${Date.now()}-${Math.random()}`,
    });

    if (!questions.length) return fail("Could not generate questions. Please try again.", {}, 502);

    const sessionRows = await db
      .insert(interviewSessions)
      .values({
        userId: user.id,
        resumeId,
        jobDescriptionId,
        title:
          text(body.title, 120) ||
          `${role} · ${interviewType === "mixed" ? "Full loop" : interviewType.replace("-", " ")}`,
        role,
        interviewType,
        difficulty,
        focusAreas,
        questionCount: questions.length,
        status: "in_progress",
        provider: meta.provider,
      })
      .returning();
    const session = sessionRows[0];

    const questionRows = await db
      .insert(interviewQuestions)
      .values(
        questions.map((question, position) => ({
          sessionId: session.id,
          position,
          text: question.text.slice(0, 1000),
          category: question.category,
          difficulty: question.difficulty,
          expectedPoints: question.expectedPoints,
        })),
      )
      .returning();

    return Response.json(
      {
        session,
        questions: questionRows,
        provider: meta.provider,
        model: meta.model,
        ai: aiStatus().mode,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[sessions:create] unexpected:", error);
    return fail("We could not start this interview. Please try again.", {}, 500);
  }
}
