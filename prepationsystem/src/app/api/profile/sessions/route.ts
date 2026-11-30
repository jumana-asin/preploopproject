import { and, desc, eq, gt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { authSessions } from "@/db/schema";
import { requireApiUser, SESSION_COOKIE, unauthorized } from "@/lib/auth";

export async function GET() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const jar = await cookies();
  const current = jar.get(SESSION_COOKIE)?.value ?? "";
  const rows = await db
    .select()
    .from(authSessions)
    .where(and(eq(authSessions.userId, user.id), gt(authSessions.expiresAt, new Date())))
    .orderBy(desc(authSessions.createdAt));

  return Response.json({
    sessions: rows.map((row) => ({
      id: row.token.slice(0, 8),
      current: row.token === current,
      userAgent: row.userAgent,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    })),
  });
}

/** Signs out every session except the one making the request. */
export async function DELETE() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const jar = await cookies();
  const current = jar.get(SESSION_COOKIE)?.value ?? "";
  const deleted = await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, user.id), ne(authSessions.token, current)))
    .returning({ token: authSessions.token });
  return Response.json({ ok: true, signedOut: deleted.length });
}
