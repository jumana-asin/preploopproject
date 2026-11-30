import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobDescriptions, questionBank } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { generateQuestionsSmart } from "@/lib/ai-service";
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
      .from(jobDescriptions)
      .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, user.id)))
      .limit(1);
    const jd = rows[0];
    if (!jd) return fail("Job description not found.", {}, 404);

    const { questions, meta } = await generateQuestionsSmart({
      role: jd.role,
      interviewType: "mixed",
      difficulty: "medium",
      count: 3,
      jobDescription: jd.content,
      skills: jd.analysis?.mustHaveSkills ?? [],
      focusAreas: jd.analysis?.interviewThemes?.slice(0, 3) ?? [],
      seed: `${jd.id}-${Date.now()}`,
    });

    if (!questions.length) return fail("Could not generate questions for that role.", {}, 502);

    const inserted = await db
      .insert(questionBank)
      .values(
        questions.map((item) => ({
          userId: user.id,
          text: item.text,
          category: item.category,
          difficulty: item.difficulty,
          role: jd.role,
          tags: ["job-description", jd.analysis?.seniority ?? "mid"],
          expectedPoints: item.expectedPoints,
          source: "job",
          provider: meta.provider,
          notes: `From job description "${jd.title}"${jd.company ? ` at ${jd.company}` : ""}.`,
          isSaved: true,
        })),
      )
      .returning();

    return Response.json({ items: inserted, provider: meta.provider }, { status: 201 });
  } catch (error) {
    console.error("[job-descriptions:questions] unexpected:", error);
    return fail("We could not generate questions for that role.", {}, 500);
  }
}
