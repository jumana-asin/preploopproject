import SettingsView from "@/components/SettingsView";
import { requireUser } from "@/lib/auth";
import { isDevAuthBypassEnabled } from "@/lib/dev-auth-bypass";
import { getQuestionBank, getResumes, getSessionSummaries } from "@/lib/queries";
import { sql, eq } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, interviewSessions } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [sessions, resumes, questions, answerRows] = await Promise.all([
    getSessionSummaries(user.id),
    getResumes(user.id),
    getQuestionBank(user.id),
    db
      .select({ count: sql<number>`count(*)` })
      .from(evaluations)
      .innerJoin(interviewSessions, eq(interviewSessions.id, evaluations.sessionId))
      .where(eq(interviewSessions.userId, user.id)),
  ]);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Settings</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Account & interview preferences</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Keep your target role current — the AI coach personalises every mock from these details.
        </p>
      </header>
      <SettingsView
        openAccess={isDevAuthBypassEnabled()}
        user={{
          name: user.name,
          email: user.email,
          targetRole: user.targetRole,
          experienceLevel: user.experienceLevel,
          weeklyGoal: user.weeklyGoal,
          createdAt: user.createdAt.toISOString(),
          role: user.role,
        }}
        stats={{
          sessions: sessions.length,
          answers: Number(answerRows[0]?.count ?? 0),
          questions: questions.length,
          resumes: resumes.length,
        }}
      />
    </div>
  );
}
