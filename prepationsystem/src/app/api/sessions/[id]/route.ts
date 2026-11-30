import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { interviewSessions } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { isUuid, notFoundJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const rows = await db
    .select()
    .from(interviewSessions)
    .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
    .limit(1);
  if (!rows[0]) return Response.json({ error: "Session not found." }, { status: 404 });
  return Response.json({ session: rows[0] });
}

export async function PATCH(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  let body: { title?: string; status?: string };
  try {
    body = (await request.json()) as { title?: string; status?: string };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) values.title = body.title.trim().slice(0, 120);
  if (body.status === "in_progress" || body.status === "completed") values.status = body.status;
  if (!Object.keys(values).length) {
    return Response.json({ error: "Nothing to update." }, { status: 400 });
  }

  const updated = await db
    .update(interviewSessions)
    .set(values)
    .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
    .returning();

  if (!updated[0]) return Response.json({ error: "Session not found." }, { status: 404 });
  return Response.json({ session: updated[0] });
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const deleted = await db
    .delete(interviewSessions)
    .where(and(eq(interviewSessions.id, id), eq(interviewSessions.userId, user.id)))
    .returning({ id: interviewSessions.id });
  if (!deleted[0]) return Response.json({ error: "Session not found." }, { status: 404 });
  return Response.json({ ok: true });
}
