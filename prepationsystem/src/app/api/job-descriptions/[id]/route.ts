import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobDescriptions, resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { analyzeJobDescriptionSmart } from "@/lib/ai-service";
import { ValidationError, fail, isUuid, notFoundJson, readJson, text } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  const rows = await db
    .select()
    .from(jobDescriptions)
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function GET(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const item = await owned(user.id, id);
  if (!item) return fail("Job description not found.", {}, 404);
  return Response.json({ item });
}

export async function PATCH(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const existing = await owned(user.id, id);
    if (!existing) return fail("Job description not found.", {}, 404);

    const body = await readJson<{ title?: string; company?: string; role?: string; content?: string }>(request);
    const values: Record<string, unknown> = { updatedAt: new Date() };

    const title = text(body.title, 160);
    const role = text(body.role, 120);
    const content = text(body.content, 20000);
    if (title.length >= 2) values.title = title;
    if (role) values.role = role;
    if (typeof body.company === "string") values.company = text(body.company, 120) || null;

    if (content && content !== existing.content) {
      if (content.length < 60) return fail("Job description is too short.", { content: "Too short." }, 422);
      const primaryRows = await db
        .select({ skills: resumes.skills, content: resumes.content })
        .from(resumes)
        .where(eq(resumes.userId, user.id))
        .orderBy(desc(resumes.isPrimary), desc(resumes.updatedAt))
        .limit(1);
      const { analysis, meta } = await analyzeJobDescriptionSmart({
        content,
        title: title || existing.title,
        role: role || existing.role,
        resumeSkills: primaryRows[0]?.skills ?? [],
        resumeText: primaryRows[0]?.content ?? null,
      });
      values.content = content;
      values.analysis = analysis;
      values.provider = meta.provider;
    }

    const updated = await db
      .update(jobDescriptions)
      .set(values)
      .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, user.id)))
      .returning();

    return Response.json({ item: updated[0] });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[job-descriptions:update] unexpected:", error);
    return fail("We could not update that job description.", {}, 500);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const deleted = await db
    .delete(jobDescriptions)
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, user.id)))
    .returning({ id: jobDescriptions.id });
  if (!deleted[0]) return fail("Job description not found.", {}, 404);
  return Response.json({ ok: true });
}
