import { desc, eq, sql } from "drizzle-orm";
import AdminConsole from "@/components/AdminConsole";
import { db } from "@/db";
import { evaluations, interviewSessions, jobDescriptions, questionBank, resumes, users } from "@/db/schema";
import { aiStatus } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await requireAdmin("/dashboard/admin");

  const [countsRow] = await db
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

  const userRows = await db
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
    .limit(50);

  const sessionRows = await db
    .select({
      id: interviewSessions.id,
      title: interviewSessions.title,
      role: interviewSessions.role,
      interviewType: interviewSessions.interviewType,
      status: interviewSessions.status,
      overallScore: interviewSessions.overallScore,
      questionCount: interviewSessions.questionCount,
      createdAt: interviewSessions.createdAt,
      userName: users.name,
      userEmail: users.email,
    })
    .from(interviewSessions)
    .innerJoin(users, eq(users.id, interviewSessions.userId))
    .orderBy(desc(interviewSessions.createdAt))
    .limit(25);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Admin</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Platform management</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Signed in as {admin.email}. Only admins can see this page; every action is authorised again on the server.
        </p>
      </header>
      <AdminConsole
        currentUserId={admin.id}
        ai={aiStatus()}
        counts={{
          users: Number(countsRow?.users ?? 0),
          admins: Number(countsRow?.admins ?? 0),
          sessions: Number(countsRow?.sessions ?? 0),
          completed: Number(countsRow?.completed ?? 0),
          answers: Number(countsRow?.answers ?? 0),
          resumes: Number(countsRow?.resumes ?? 0),
          jobDescriptions: Number(countsRow?.jobDescriptions ?? 0),
          questions: Number(countsRow?.questions ?? 0),
          avgScore: Number(countsRow?.avgScore ?? 0),
        }}
        users={userRows.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role,
          targetRole: row.targetRole,
          experienceLevel: row.experienceLevel,
          createdAt: row.createdAt.toISOString(),
          lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
          sessions: Number(row.sessions ?? 0),
          answers: Number(row.answers ?? 0),
        }))}
        sessions={sessionRows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
