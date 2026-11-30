import { db } from "@/db";
import { questionBank, resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { generateBankQuestionsSmart } from "@/lib/ai-service";
import { CATEGORIES, DIFFICULTIES, resumeSkillsFromContent } from "@/lib/format";
import { getQuestionBank } from "@/lib/queries";
import { and, eq } from "drizzle-orm";

export async function GET() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const items = await getQuestionBank(user.id);
  return Response.json({ items });
}

type Body = {
  mode?: "manual" | "generate";
  text?: string;
  category?: string;
  difficulty?: string;
  role?: string;
  tags?: string | string[];
  notes?: string;
  expectedPoints?: string | string[];
  count?: number;
  resumeId?: string;
  isSaved?: boolean;
};

function toList(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.map((entry) => String(entry).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[,\n]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  try {

  const category = (CATEGORIES as readonly string[]).includes(body.category ?? "")
    ? (body.category as string)
    : "technical";
  const difficulty = (DIFFICULTIES as readonly string[]).includes(body.difficulty ?? "")
    ? (body.difficulty as string)
    : "medium";
  const role = (body.role ?? user.targetRole).trim() || user.targetRole;

  if (body.mode === "generate") {
    const count = Math.min(5, Math.max(1, Math.round(Number(body.count ?? 3))));
    let skills: string[] = [];
    if (body.resumeId) {
      const rows = await db
        .select()
        .from(resumes)
        .where(and(eq(resumes.id, body.resumeId), eq(resumes.userId, user.id)))
        .limit(1);
      if (rows[0]) skills = rows[0].skills ?? [];
    }

    const { questions: generated, meta } = await generateBankQuestionsSmart({
      role,
      category: category as (typeof CATEGORIES)[number],
      count,
      skills,
      seed: `${Date.now()}-${Math.random()}`,
    });

    if (!generated.length) {
      return Response.json({ error: "Could not generate questions. Please try again." }, { status: 502 });
    }

    const inserted = await db
      .insert(questionBank)
      .values(
        generated.map((item) => ({
          userId: user.id,
          text: item.text,
          category: item.category,
          difficulty: item.difficulty,
          role,
          tags: [item.category, difficulty],
          expectedPoints: item.expectedPoints,
          source: "ai",
          provider: meta.provider,
          isSaved: true,
        })),
      )
      .returning();

    return Response.json({ items: inserted, provider: meta.provider, model: meta.model }, { status: 201 });
  }

  const text = (body.text ?? "").trim();
  if (text.length < 10) {
    return Response.json({ error: "Write a question with at least 10 characters." }, { status: 400 });
  }
  const points = toList(body.expectedPoints);

  const inserted = await db
    .insert(questionBank)
    .values({
      userId: user.id,
      text,
      category,
      difficulty,
      role,
      tags: toList(body.tags),
      expectedPoints: points,
      source: "manual",
      provider: "manual",
      notes: body.notes?.trim() || null,
      isSaved: body.isSaved ?? true,
    })
    .returning();

  return Response.json({ items: inserted }, { status: 201 });
  } catch (error) {
    console.error("[questions:create] unexpected:", error);
    return Response.json({ error: "We could not save that question. Please try again." }, { status: 500 });
  }
}
