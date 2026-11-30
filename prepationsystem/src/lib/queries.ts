import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  evaluations,
  followUp,
  interviewQuestions,
  interviewSessions,
  jobDescriptions,
  questionBank,
  resumes,
  type Evaluation,
  type FollowUp,
  type InterviewQuestion,
  type InterviewSession,
} from "@/db/schema";
import { average, clamp, label } from "@/lib/format";

export type SessionSummary = InterviewSession & { answered: number };

export type Analytics = {
  sessions: SessionSummary[];
  completedCount: number;
  totalAnswers: number;
  readiness: number;
  averageScore: number;
  trend: { date: string; score: number }[];
  categories: { category: string; average: number; count: number }[];
  dimensions: { key: string; label: string; average: number }[];
  streak: number;
  weakest: string[];
  strongest: string[];
  improvement: number;
  inProgress: SessionSummary | null;
};

export async function getSessionSummaries(userId: string): Promise<SessionSummary[]> {
  const rows = await db
    .select({
      session: interviewSessions,
      answered: sql<number>`count(${interviewQuestions.id}) filter (where ${interviewQuestions.answeredAt} is not null)`,
    })
    .from(interviewSessions)
    .leftJoin(interviewQuestions, eq(interviewQuestions.sessionId, interviewSessions.id))
    .where(eq(interviewSessions.userId, userId))
    .groupBy(interviewSessions.id)
    .orderBy(desc(interviewSessions.createdAt));

  return rows.map((row) => ({ ...row.session, answered: Number(row.answered ?? 0) }));
}

export async function getAnalytics(userId: string): Promise<Analytics> {
  const sessions = await getSessionSummaries(userId);
  const evaluationRows = await db
    .select({
      question: interviewQuestions,
      evaluation: evaluations,
    })
    .from(evaluations)
    .innerJoin(interviewSessions, eq(interviewSessions.id, evaluations.sessionId))
    .innerJoin(interviewQuestions, eq(interviewQuestions.id, evaluations.questionId))
    .where(eq(interviewSessions.userId, userId))
    .orderBy(asc(evaluations.createdAt));

  const completed = sessions
    .filter((session) => session.status === "completed" && typeof session.overallScore === "number")
    .sort((a, b) => {
      const aTime = (a.completedAt ?? a.createdAt).getTime();
      const bTime = (b.completedAt ?? b.createdAt).getTime();
      return aTime - bTime;
    });

  const inProgress = sessions.find((session) => session.status !== "completed") ?? null;
  const sessionScores = completed.map((session) => session.overallScore as number);
  const averageScore = average(sessionScores);

  const recent = sessionScores.slice(-5);
  const weighted =
    recent.length > 0
      ? recent.reduce((sum, score, index) => sum + score * (index + 1), 0) /
        recent.reduce((sum, _score, index) => sum + (index + 1), 0)
      : 0;

  const totalQuestions = completed.reduce((sum, session) => sum + session.questionCount, 0);
  const answeredInCompleted = completed.reduce((sum, session) => sum + session.answered, 0);
  const coverage = totalQuestions ? answeredInCompleted / totalQuestions : 0;

  const categoryMap = new Map<string, number[]>();
  for (const row of evaluationRows) {
    const category = row.question.category;
    const list = categoryMap.get(category) ?? [];
    list.push(row.evaluation.overall);
    categoryMap.set(category, list);
  }
  const categories = Array.from(categoryMap.entries())
    .map(([category, scores]) => ({ category, average: average(scores), count: scores.length }))
    .sort((a, b) => b.count - a.count);

  const breadth = Math.min(1, categories.length / 4);
  const readiness = completed.length ? clamp(weighted * 0.7 + coverage * 100 * 0.18 + breadth * 100 * 0.12) : 0;

  const dimensionKeys = ["relevance", "clarity", "depth", "structure"] as const;
  const dimensions = dimensionKeys.map((key) => ({
    key,
    label: key[0].toUpperCase() + key.slice(1),
    average: evaluationRows.length ? average(evaluationRows.map((row) => row.evaluation[key])) : 0,
  }));

  const activityDates = new Set(
    sessions
      .map((session) => (session.completedAt ?? session.createdAt).toISOString().slice(0, 10))
      .concat(evaluationRows.map((row) => row.evaluation.createdAt.toISOString().slice(0, 10))),
  );
  let streak = 0;
  const cursor = new Date();
  for (let index = 0; index < 365; index += 1) {
    const day = cursor.toISOString().slice(0, 10);
    if (activityDates.has(day)) {
      streak += 1;
    } else if (index > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  const sortedByScore = [...categories].sort((a, b) => a.average - b.average);
  const trend = completed.slice(-8).map((session) => ({
    date: (session.completedAt ?? session.createdAt).toISOString(),
    score: session.overallScore as number,
  }));

  return {
    sessions,
    completedCount: completed.length,
    totalAnswers: evaluationRows.length,
    readiness,
    averageScore,
    trend,
    categories,
    dimensions,
    streak,
    weakest: sortedByScore.slice(0, 2).map((entry) => entry.category),
    strongest: sortedByScore.slice(-2).reverse().map((entry) => entry.category),
    improvement:
      sessionScores.length >= 2 ? sessionScores[sessionScores.length - 1] - sessionScores[0] : 0,
    inProgress,
  };
}

export type SessionDetail = {
  session: InterviewSession;
  questions: (InterviewQuestion & { evaluation: Evaluation | null; followUp: FollowUp | null })[];
  resumeTitle: string | null;
  jobTitle: string | null;
};

export async function getSessionDetail(userId: string, sessionId: string): Promise<SessionDetail | null> {
  const rows = await db
    .select({
      session: interviewSessions,
      resumeTitle: resumes.title,
      jobTitle: jobDescriptions.title,
    })
    .from(interviewSessions)
    .leftJoin(resumes, eq(resumes.id, interviewSessions.resumeId))
    .leftJoin(jobDescriptions, eq(jobDescriptions.id, interviewSessions.jobDescriptionId))
    .where(and(eq(interviewSessions.id, sessionId), eq(interviewSessions.userId, userId)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  const questionRows = await db
    .select({ question: interviewQuestions, evaluation: evaluations, followUp: followUp })
    .from(interviewQuestions)
    .leftJoin(evaluations, eq(evaluations.questionId, interviewQuestions.id))
    .leftJoin(followUp, eq(followUp.evaluationId, evaluations.id))
    .where(eq(interviewQuestions.sessionId, sessionId))
    .orderBy(asc(interviewQuestions.position));

  return {
    session: row.session,
    resumeTitle: row.resumeTitle,
    jobTitle: row.jobTitle,
    questions: questionRows.map((entry) => ({
      ...entry.question,
      evaluation: entry.evaluation,
      followUp: entry.followUp,
    })),
  };
}

export async function getResumes(userId: string) {
  const rows = await db
    .select()
    .from(resumes)
    .where(eq(resumes.userId, userId))
    .orderBy(desc(resumes.isPrimary), desc(resumes.updatedAt));

  const counts = await db
    .select({
      resumeId: interviewSessions.resumeId,
      count: sql<number>`count(*)`,
    })
    .from(interviewSessions)
    .where(and(eq(interviewSessions.userId, userId), isNotNull(interviewSessions.resumeId)))
    .groupBy(interviewSessions.resumeId);

  const countMap = new Map(counts.map((entry) => [entry.resumeId, Number(entry.count)]));
  return rows.map((resume) => ({ ...resume, usageCount: countMap.get(resume.id) ?? 0 }));
}

export type EvaluationFeedItem = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  questionText: string;
  category: string;
  overall: number;
  improvement: string | null;
  createdAt: Date;
};

export async function getRecentEvaluations(userId: string, limit = 6): Promise<EvaluationFeedItem[]> {
  const rows = await db
    .select({
      evaluation: evaluations,
      question: interviewQuestions,
      session: interviewSessions,
    })
    .from(evaluations)
    .innerJoin(interviewSessions, eq(interviewSessions.id, evaluations.sessionId))
    .innerJoin(interviewQuestions, eq(interviewQuestions.id, evaluations.questionId))
    .where(eq(interviewSessions.userId, userId))
    .orderBy(desc(evaluations.createdAt))
    .limit(60);

  return rows
    .sort((a, b) => a.evaluation.overall - b.evaluation.overall)
    .slice(0, limit)
    .map((row) => ({
      id: row.evaluation.id,
      sessionId: row.session.id,
      sessionTitle: row.session.title,
      questionText: row.question.text,
      category: row.question.category,
      overall: row.evaluation.overall,
      improvement: (row.evaluation.improvements ?? [])[0] ?? null,
      createdAt: row.evaluation.createdAt,
    }));
}

export async function getQuestionBank(userId: string) {
  return db
    .select()
    .from(questionBank)
    .where(eq(questionBank.userId, userId))
    .orderBy(desc(questionBank.createdAt));
}

export function categoryLabel(category: string): string {
  return label(category);
}
