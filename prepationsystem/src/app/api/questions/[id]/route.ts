import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questionBank } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { CATEGORIES, DIFFICULTIES } from "@/lib/format";
import { isUuid, notFoundJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  let body: {
    text?: string;
    category?: string;
    difficulty?: string;
    role?: string;
    tags?: string[] | string;
    notes?: string;
    expectedPoints?: string[] | string;
    isSaved?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (typeof body.text === "string" && body.text.trim().length >= 10) values.text = body.text.trim();
  if (typeof body.category === "string" && (CATEGORIES as readonly string[]).includes(body.category)) {
    values.category = body.category;
  }
  if (typeof body.difficulty === "string" && (DIFFICULTIES as readonly string[]).includes(body.difficulty)) {
    values.difficulty = body.difficulty;
  }
  if (typeof body.role === "string" && body.role.trim()) values.role = body.role.trim();
  if (typeof body.notes === "string") values.notes = body.notes.trim() || null;
  if (typeof body.isSaved === "boolean") values.isSaved = body.isSaved;
  if (Array.isArray(body.tags)) {
    values.tags = body.tags.map((entry) => String(entry).trim()).filter(Boolean);
  } else if (typeof body.tags === "string") {
    values.tags = body.tags.split(",").map((entry) => entry.trim()).filter(Boolean);
  }
  if (Array.isArray(body.expectedPoints)) {
    values.expectedPoints = body.expectedPoints.map((entry) => String(entry).trim()).filter(Boolean);
  } else if (typeof body.expectedPoints === "string") {
    values.expectedPoints = body.expectedPoints
      .split(/[\n,]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  if (!Object.keys(values).length) {
    return Response.json({ error: "Nothing to update." }, { status: 400 });
  }

  const updated = await db
    .update(questionBank)
    .set(values)
    .where(and(eq(questionBank.id, id), eq(questionBank.userId, user.id)))
    .returning();

  if (!updated[0]) return Response.json({ error: "Question not found." }, { status: 404 });
  return Response.json({ item: updated[0] });
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const deleted = await db
    .delete(questionBank)
    .where(and(eq(questionBank.id, id), eq(questionBank.userId, user.id)))
    .returning({ id: questionBank.id });
  if (!deleted[0]) return Response.json({ error: "Question not found." }, { status: 404 });
  return Response.json({ ok: true });
}
