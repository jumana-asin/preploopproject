import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { interviewSessions, users } from "@/db/schema";
import { apiAdminGuard } from "@/lib/auth";

export async function GET() {
  const guard = await apiAdminGuard();
  if ("response" in guard) return guard.response;

  const rows = await db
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
    .limit(50);

  return Response.json({ sessions: rows });
}
