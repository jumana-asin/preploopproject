import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { analyzeResumeSmart, extractSkills } from "@/lib/ai-service";
import { fail, isUuid, notFoundJson } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const rows = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
      .limit(1);
    const resume = rows[0];
    if (!resume) return fail("Resume not found.", {}, 404);

    const { analysis, meta } = await analyzeResumeSmart({
      content: resume.content,
      targetRole: resume.targetRole,
    });
    const skills = Array.from(new Set([...(analysis.skills ?? []), ...extractSkills(resume.content)])).slice(0, 24);

    const updated = await db
      .update(resumes)
      .set({ analysis, skills, provider: meta.provider, updatedAt: new Date() })
      .where(eq(resumes.id, resume.id))
      .returning();

    return Response.json({ resume: updated[0], provider: meta.provider, model: meta.model });
  } catch (error) {
    console.error("[resumes:analyze] unexpected:", error);
    return fail("We could not analyse that resume right now.", {}, 500);
  }
}
