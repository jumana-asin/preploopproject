import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, interviewSessions, jobDescriptions, questionBank, resumes, users } from "@/db/schema";
import { apiAdminGuard } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";
import { seedHealth } from "@/db/seed";

export async function GET() {
  const guard = await apiAdminGuard();
  if ("response" in guard) return guard.response;

  const [counts] = await db
    .select({
      users: sql<number>`(select count(*) from ${users})`,
      admins: sql<number>`(select count(*) from ${users} where role = 'admin')`,
      sessions: sql<number>`(select count(*) from ${interviewSessions})`,
      completed: sql<number>`(select count(*) from ${interviewSessions} where status = 'completed')`,
      answers: sql<number>`(select count(*) from ${evaluations})`,
      resumes: sql<number>`(select count(*) from ${resumes})`,
      jobDescriptions: sql<number>`(select count(*) from ${jobDescriptions})`,
      questions: sql<number>`(select count(*) from ${questionBank})`,
      avgScore: sql<number>`(select coalesce(round(avg(overall)), 0) from ${evaluations})`,
    })
    .from(users)
    .limit(1);

  const recentUsers = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      targetRole: users.targetRole,
      experienceLevel: users.experienceLevel,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      sessions: sql<number>`(select count(*) from ${interviewSessions} where ${interviewSessions.userId} = ${users.id})`,
      answers: sql<number>`(select count(*) from ${evaluations} where ${evaluations.sessionId} in (select id from ${interviewSessions} where user_id = ${users.id}))`,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(25);

  const ai = aiStatus();
  return Response.json({
    counts: {
      users: Number(counts?.users ?? 0),
      admins: Number(counts?.admins ?? 0),
      sessions: Number(counts?.sessions ?? 0),
      completed: Number(counts?.completed ?? 0),
      answers: Number(counts?.answers ?? 0),
      resumes: Number(counts?.resumes ?? 0),
      jobDescriptions: Number(counts?.jobDescriptions ?? 0),
      questions: Number(counts?.questions ?? 0),
      avgScore: Number(counts?.avgScore ?? 0),
    },
    recentUsers: recentUsers.map((entry) => ({
      ...entry,
      sessions: Number(entry.sessions ?? 0),
      answers: Number(entry.answers ?? 0),
    })),
    ai,
    seed: seedHealth(),
  });
}
