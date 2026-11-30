import { eq } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { requireApiUser, unauthorized } from "@/lib/auth";
import { analyzeResumeSmart, extractSkills } from "@/lib/ai-service";
import { getResumes } from "@/lib/queries";
import { fail, readJson, text, ValidationError } from "@/lib/validate";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".json", ".rtf", ".csv"];

export async function GET() {
  const user = await requireApiUser();
  if (!user) return unauthorized();
  const items = await getResumes(user.id);
  return Response.json({ resumes: items });
}

function stripRtf(value: string): string {
  return value
    .replace(/\\par[d]?/g, "\n")
    .replace(/\{\\[^{}]*\}/g, "")
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let title = "";
    let targetRole = user.targetRole;
    let content = "";
    let knownSkills: string[] = [];
    let isPrimary = false;
    let fileName: string | null = null;
    let fileSize: number | null = null;
    let mimeType: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      title = text(formData.get("title"), 160);
      targetRole = text(formData.get("targetRole"), 120) || user.targetRole;
      isPrimary = formData.get("isPrimary") === "true";
      const pasted = text(formData.get("content"), 20000);
      const skillsInput = text(formData.get("skills"), 500);
      knownSkills = skillsInput ? skillsInput.split(",").map((entry) => entry.trim()).filter(Boolean) : [];

      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_FILE_BYTES) {
          return fail("That file is larger than 2 MB. Paste the text instead.", { file: "File too large." }, 413);
        }
        const lower = file.name.toLowerCase();
        const extension = TEXT_EXTENSIONS.find((candidate) => lower.endsWith(candidate));
        if (!extension) {
          return fail(
            "Only plain-text resumes can be read directly (.txt, .md, .json, .rtf, .csv). For PDF or DOCX, copy the text and paste it below.",
            { file: "Unsupported file type." },
            415,
          );
        }
        const raw = Buffer.from(await file.arrayBuffer()).toString("utf8");
        content = extension === ".rtf" ? stripRtf(raw) : raw;
        fileName = file.name.slice(0, 200);
        fileSize = file.size;
        mimeType = file.type || "text/plain";
        if (!title) title = file.name.replace(/\.[^.]+$/, "").slice(0, 160);
      } else if (pasted) {
        content = pasted;
      } else {
        return fail("Attach a text resume or paste your resume content.", { content: "Resume content is required." }, 422);
      }
    } else {
      const body = await readJson<{
        title?: string;
        targetRole?: string;
        content?: string;
        skills?: string;
        isPrimary?: boolean;
      }>(request);
      title = text(body.title, 160);
      targetRole = text(body.targetRole, 120) || user.targetRole;
      content = text(body.content, 20000);
      isPrimary = Boolean(body.isPrimary);
      knownSkills = typeof body.skills === "string"
        ? body.skills.split(",").map((entry) => entry.trim()).filter(Boolean)
        : [];
    }

    if (title.length < 2) title = `${targetRole} resume`;
    if (content.trim().length < 40) {
      return fail(
        "Resume content must be at least 40 characters. Paste a fuller version of your resume.",
        { content: "Resume content is too short." },
        422,
      );
    }

    const analysis = await analyzeResumeSmart({ content, targetRole });
    const skills = Array.from(
      new Set([...knownSkills, ...(analysis.analysis.skills ?? []), ...extractSkills(content)]),
    ).slice(0, 24);

    if (isPrimary) {
      await db.update(resumes).set({ isPrimary: false }).where(eq(resumes.userId, user.id));
    }

    const inserted = await db
      .insert(resumes)
      .values({
        userId: user.id,
        title,
        targetRole,
        content,
        skills,
        analysis: analysis.analysis,
        provider: analysis.meta.provider,
        fileName,
        fileSize,
        mimeType,
        isPrimary,
      })
      .returning();

    return Response.json(
      { resume: inserted[0], provider: analysis.meta.provider, model: analysis.meta.model },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[resumes:create] unexpected:", error);
    return fail("We could not save that resume. Please try again.", {}, 500);
  }
}
