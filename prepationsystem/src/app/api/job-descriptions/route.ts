import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobDescriptions, resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { analyzeJobDescriptionSmart } from "@/lib/ai-service";
import { fail, readJson, text, ValidationError } from "@/lib/validate";

export async function GET() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const rows = await db
    .select()
    .from(jobDescriptions)
    .where(eq(jobDescriptions.userId, user.id))
    .orderBy(desc(jobDescriptions.createdAt));
  return Response.json({ items: rows });
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  try {
    const body = await readJson<{ title?: string; company?: string; role?: string; content?: string }>(request);
    const title = text(body.title, 160);
    const content = text(body.content, 20000);
    const role = text(body.role, 120) || user.targetRole;

    if (title.length < 2) return fail("Give this job description a title.", { title: "Title is required." }, 422);
    if (content.length < 60) {
      return fail("Paste the full job description (at least 60 characters).", { content: "Too short." }, 422);
    }

    const primaryResumeRows = await db
      .select({ skills: resumes.skills, content: resumes.content })
      .from(resumes)
      .where(eq(resumes.userId, user.id))
      .orderBy(desc(resumes.isPrimary), desc(resumes.updatedAt))
      .limit(1);
    const primaryResume = primaryResumeRows[0] ?? null;

    const { analysis, meta } = await analyzeJobDescriptionSmart({
      content,
      title,
      role,
      resumeSkills: primaryResume?.skills ?? [],
      resumeText: primaryResume?.content ?? null,
    });

    const inserted = await db
      .insert(jobDescriptions)
      .values({
        userId: user.id,
        title,
        company: text(body.company, 120) || null,
        role,
        content,
        analysis,
        provider: meta.provider,
      })
      .returning();

    return Response.json({ item: inserted[0], provider: meta.provider, model: meta.model }, { status: 201 });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[job-descriptions:create] unexpected:", error);
    return fail("We could not analyse that job description.", {}, 500);
  }
}
