import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { analyzeResumeSmart, extractSkills } from "@/lib/ai-service";
import { ValidationError, fail, isUuid, notFoundJson, readJson, text } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const rows = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1);
  if (!rows[0]) return fail("Resume not found.", {}, 404);
  return Response.json({ resume: rows[0] });
}

export async function PATCH(request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const body = await readJson<{
      title?: string;
      targetRole?: string;
      content?: string;
      skills?: string;
      isPrimary?: boolean;
    }>(request);

    const rows = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
      .limit(1);
    const existing = rows[0];
    if (!existing) return fail("Resume not found.", {}, 404);

    const values: Record<string, unknown> = { updatedAt: new Date() };
    const title = text(body.title, 160);
    if (title.length >= 2) values.title = title;
    const targetRole = text(body.targetRole, 120);
    if (targetRole) values.targetRole = targetRole;

    const content = text(body.content, 20000);
    if (content && content.length < 40) {
      return fail("Resume content must be at least 40 characters.", { content: "Too short." }, 422);
    }
    if (content && content !== existing.content) {
      const knownSkills = typeof body.skills === "string"
        ? body.skills.split(",").map((entry) => entry.trim()).filter(Boolean)
        : [];
      const { analysis, meta } = await analyzeResumeSmart({
        content,
        targetRole: targetRole || existing.targetRole,
      });
      values.content = content;
      values.analysis = analysis;
      values.provider = meta.provider;
      values.skills = Array.from(
        new Set([...knownSkills, ...(analysis.skills ?? []), ...extractSkills(content)]),
      ).slice(0, 24);
    }

    if (typeof body.isPrimary === "boolean") {
      values.isPrimary = body.isPrimary;
      if (body.isPrimary) {
        await db.update(resumes).set({ isPrimary: false }).where(eq(resumes.userId, user.id));
      }
    }

    const updated = await db
      .update(resumes)
      .set(values)
      .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
      .returning();

    if (!updated[0]) return fail("Resume not found.", {}, 404);
    return Response.json({ resume: updated[0] });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[resumes:update] unexpected:", error);
    return fail("We could not update that resume. Please try again.", {}, 500);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();
  const deleted = await db
    .delete(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .returning({ id: resumes.id });
  if (!deleted[0]) return fail("Resume not found.", {}, 404);
  return Response.json({ ok: true });
}
