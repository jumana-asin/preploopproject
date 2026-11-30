import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questionBank, resumes } from "@/db/schema";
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
      .from(resumes)
      .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
      .limit(1);
    const resume = rows[0];
    if (!resume) return fail("Resume not found.", {}, 404);

    const { questions, meta } = await generateQuestionsSmart({
      role: resume.targetRole,
      interviewType: "technical",
      difficulty: "medium",
      count: 3,
      skills: resume.skills ?? [],
      resumeText: resume.content,
      focusAreas: ["resume claims", "measurable impact"],
      seed: `${resume.id}-${Date.now()}`,
    });

    if (!questions.length) return fail("Could not generate questions from that resume.", {}, 502);

    const inserted = await db
      .insert(questionBank)
      .values(
        questions.map((item, index) => ({
          userId: user.id,
          text: item.text,
          category: item.category,
          difficulty: item.difficulty,
          role: resume.targetRole,
          tags: [index === 0 ? "resume" : item.category, ...(resume.skills ?? []).slice(0, 2)],
          expectedPoints: item.expectedPoints,
          source: "resume",
          provider: meta.provider,
          notes: `Generated from "${resume.title}".`,
          isSaved: true,
        })),
      )
      .returning();

    return Response.json({ items: inserted, provider: meta.provider }, { status: 201 });
  } catch (error) {
    console.error("[resumes:questions] unexpected:", error);
    return fail("We could not generate questions from that resume.", {}, 500);
  }
}
