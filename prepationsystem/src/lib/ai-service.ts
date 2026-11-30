import { aiJson, getAiProvider, safeNumber, safeString, safeStringArray } from "@/lib/ai";
import { evaluateAnswer, type EvaluationResult } from "@/lib/evaluator";
import { generateInterviewQuestions, generateQuestionBankItems } from "@/lib/questions";
import type { Category, Difficulty, InterviewType } from "@/lib/format";
import type { JobAnalysis, ResumeAnalysis } from "@/db/schema";

export type AiQuestion = {
  text: string;
  category: Category;
  difficulty: Difficulty;
  expectedPoints: string[];
};

export type GenerateMeta = { provider: string; model: string };

const SYSTEM_COACH =
  "You are a senior engineering hiring manager and interview coach. You produce realistic, specific interview questions and rigorous, honest feedback. Never invent candidate experience. Always respond with a single JSON object and no commentary.";

function normaliseCategory(value: unknown, fallback: Category): Category {
  const allowed: Category[] = ["technical", "hr", "behavioral", "system-design"];
  const candidate = String(value ?? "").toLowerCase().replace(/\s+/g, "-");
  return allowed.includes(candidate as Category) ? (candidate as Category) : fallback;
}

function normaliseDifficulty(value: unknown, fallback: Difficulty): Difficulty {
  const allowed: Difficulty[] = ["easy", "medium", "hard"];
  const candidate = String(value ?? "").toLowerCase();
  return allowed.includes(candidate as Difficulty) ? (candidate as Difficulty) : fallback;
}

/* ------------------------------------------------------------------ */
/* Question generation                                                 */
/* ------------------------------------------------------------------ */

export async function generateQuestionsSmart(input: {
  role: string;
  interviewType: InterviewType;
  difficulty: Difficulty;
  count: number;
  skills?: string[];
  resumeText?: string | null;
  jobDescription?: string | null;
  focusAreas?: string[];
  seed?: string;
}): Promise<{ questions: AiQuestion[]; meta: GenerateMeta }> {
  const provider = getAiProvider();
  const fallbackSeed = input.seed ?? `${Date.now()}-${Math.random()}`;
  const localFallback = (): { questions: AiQuestion[]; meta: GenerateMeta } => ({
    questions: generateInterviewQuestions({
      role: input.role,
      interviewType: input.interviewType,
      difficulty: input.difficulty,
      count: input.count,
      skills: input.skills,
      seed: fallbackSeed,
    }),
    meta: { provider: "local", model: "question-engine-v1" },
  });

  if (!provider) return localFallback();

  const context: string[] = [
    `Target role: ${input.role}`,
    `Round type: ${input.interviewType}`,
    `Difficulty: ${input.difficulty}`,
    `Number of questions: ${input.count}`,
  ];
  if (input.focusAreas?.length) context.push(`Focus areas: ${input.focusAreas.join(", ")}`);
  if (input.skills?.length) context.push(`Candidate skills from resume: ${input.skills.slice(0, 14).join(", ")}`);
  if (input.resumeText) context.push(`Resume (truncated):\n${input.resumeText.slice(0, 2500)}`);
  if (input.jobDescription) context.push(`Job description (truncated):\n${input.jobDescription.slice(0, 2500)}`);

  try {
    const { data, provider: used, model } = await aiJson<{ questions?: unknown[] }>({
      system: SYSTEM_COACH,
      user: `${context.join("\n")}

Write the interview questions. Rules:
- Mix categories according to the round type; for "mixed" include technical, behavioral, hr and system-design.
- At least one question must probe a specific claim from the resume or job description when those are provided.
- Questions must be concrete and role-specific, not generic definitions.
- "expectedPoints" are 3-5 short phrases describing what a strong answer must contain.

Return JSON exactly like:
{"questions":[{"text":"...","category":"technical","difficulty":"medium","expectedPoints":["...","..."]}]}`,
      maxTokens: 1800,
    });

    const questions = (Array.isArray(data.questions) ? data.questions : [])
      .map((entry, index) => {
        const item = entry as Record<string, unknown>;
        const text = safeString(item.text, "", 600);
        if (text.length < 12) return null;
        return {
          text,
          category: normaliseCategory(item.category, "technical"),
          difficulty: normaliseDifficulty(item.difficulty, input.difficulty),
          expectedPoints: safeStringArray(item.expectedPoints, 5).filter((point) => point.length > 3).slice(0, 5),
        } satisfies AiQuestion;
      })
      .filter((entry): entry is AiQuestion => Boolean(entry))
      .slice(0, input.count);

    if (questions.length < Math.min(2, input.count)) return localFallback();
    return {
      questions: questions.map((question) => ({
        ...question,
        expectedPoints: question.expectedPoints.length
          ? question.expectedPoints
          : generateInterviewQuestions({
              role: input.role,
              interviewType: input.interviewType,
              difficulty: input.difficulty,
              count: 1,
              seed: fallbackSeed,
            })[0]?.expectedPoints ?? [],
      })),
      meta: { provider: used, model },
    };
  } catch (error) {
    console.error("[ai] question generation failed, using rubric engine:", error);
    return localFallback();
  }
}

/* ------------------------------------------------------------------ */
/* Answer evaluation                                                   */
/* ------------------------------------------------------------------ */

export async function evaluateAnswerSmart(input: {
  question: { text: string; category: string; difficulty: string; expectedPoints: string[] };
  answer: string;
  role?: string;
  resumeText?: string | null;
}): Promise<{ evaluation: EvaluationResult; meta: GenerateMeta }> {
  const provider = getAiProvider();
  const local = evaluateAnswer(
    {
      text: input.question.text,
      category: input.question.category,
      difficulty: input.question.difficulty,
      expectedPoints: input.question.expectedPoints ?? [],
    },
    input.answer,
  );

  if (!provider) return { evaluation: local, meta: { provider: "local", model: "rubric-engine-v1" } };

  try {
    const { data, provider: used, model } = await aiJson<Record<string, unknown>>({
      system:
        "You are a rigorous interview evaluator. You score answers honestly against what a strong candidate would say. You never inflate scores. Respond with a single JSON object only.",
      user: `Question (${input.question.category}, ${input.question.difficulty}): ${input.question.text}
Target role: ${input.role ?? "Software Engineer"}
Ideas a strong answer must contain: ${(input.question.expectedPoints ?? []).join(" | ") || "not specified"}
${input.resumeText ? `Candidate resume context (truncated): ${input.resumeText.slice(0, 1200)}` : ""}

Candidate answer:
"""
${input.answer.slice(0, 4000)}
"""

Score each dimension 0-100. Be strict: 85+ only for a genuinely strong, specific, well-structured answer.
Return JSON exactly like:
{"overall":0,"relevance":0,"clarity":0,"depth":0,"structure":0,
 "summary":"2-3 sentence verdict",
 "strengths":["..."],
 "improvements":["..."],
 "modelAnswer":"a model answer in the candidate's voice",
 "keywordsHit":["expected ideas actually covered"],
 "keywordsMissing":["expected ideas missed"]}`,
      maxTokens: 1600,
    });

    const strengths = safeStringArray(data.strengths, 5);
    const improvements = safeStringArray(data.improvements, 5);
    if (!strengths.length || !improvements.length) return { evaluation: local, meta: { provider: "local", model: "rubric-engine-v1" } };

    const relevance = safeNumber(data.relevance, local.relevance);
    const clarity = safeNumber(data.clarity, local.clarity);
    const depth = safeNumber(data.depth, local.depth);
    const structure = safeNumber(data.structure, local.structure);
    const overall = safeNumber(
      data.overall,
      Math.round(relevance * 0.32 + clarity * 0.22 + depth * 0.24 + structure * 0.22),
    );

    return {
      evaluation: {
        overall,
        relevance,
        clarity,
        depth,
        structure,
        summary: safeString(data.summary, local.summary, 1200),
        strengths,
        improvements,
        modelAnswer: safeString(data.modelAnswer, local.modelAnswer, 4000),
        keywordsHit: safeStringArray(data.keywordsHit, 8),
        keywordsMissing: safeStringArray(data.keywordsMissing, 8),
      },
      meta: { provider: used, model },
    };
  } catch (error) {
    console.error("[ai] evaluation failed, using rubric engine:", error);
    return { evaluation: local, meta: { provider: "local", model: "rubric-engine-v1" } };
  }
}

/* ------------------------------------------------------------------ */
/* Follow-up questions                                                 */
/* ------------------------------------------------------------------ */

export async function generateFollowUpSmart(input: {
  question: string;
  answer: string;
  category: string;
  role: string;
  score: number;
}): Promise<{ question: string; meta: GenerateMeta }> {
  const provider = getAiProvider();
  const heuristic = (): string => {
    if (input.score < 55) {
      return `Let's go deeper on the part you skipped. Concretely, what would you actually do first, and how would you know it worked?`;
    }
    if (input.category === "behavioral" || input.category === "hr") {
      return `You mentioned the outcome — what specifically did you personally do that your teammates could not have done, and how did you measure it?`;
    }
    return `What was the strongest alternative you rejected for this, and what evidence made you choose the approach you described?`;
  };

  if (!provider) return { question: heuristic(), meta: { provider: "local", model: "followup-engine-v1" } };

  try {
    const { data, provider: used, model } = await aiJson<{ question?: string }>({
      system:
        "You are an interviewer asking one incisive follow-up question. You never repeat the original question and never ask multiple questions at once. Respond with JSON only.",
      user: `Role: ${input.role}
Original question (${input.category}): ${input.question}
Candidate answer:
"""${input.answer.slice(0, 3000)}"""

The answer scored ${input.score}/100. Ask ONE follow-up that probes the weakest or most interesting gap (missing trade-off, unproven claim, vague ownership, or unmeasured result).
Return JSON exactly like: {"question":"..."}`,
      maxTokens: 400,
    });
    const question = safeString(data.question, "", 500);
    if (question.length < 12) return { question: heuristic(), meta: { provider: "local", model: "followup-engine-v1" } };
    return { question, meta: { provider: used, model } };
  } catch (error) {
    console.error("[ai] follow-up generation failed:", error);
    return { question: heuristic(), meta: { provider: "local", model: "followup-engine-v1" } };
  }
}

/* ------------------------------------------------------------------ */
/* Resume analysis                                                     */
/* ------------------------------------------------------------------ */

const TECH_DICTIONARY = [
  "React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Express", "PostgreSQL", "MySQL",
  "MongoDB", "Redis", "GraphQL", "REST", "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Python",
  "Django", "Flask", "Java", "Spring Boot", "Go", "Rust", "C++", "Tailwind", "Figma", "Jest",
  "Playwright", "Cypress", "CI/CD", "Kafka", "Spark", "Airflow", "dbt", "SQL", "Tableau",
  "Power BI", "PyTorch", "TensorFlow", "scikit-learn", "Microservices", "System Design",
  "Accessibility", "Performance", "Leadership", "Stakeholder Management", "Agile", "Scrum",
  "A/B Testing", "Analytics", "Product Strategy", "Terraform", "Prometheus", "Grafana",
];

export function extractSkills(text: string, known: string[] = []): string[] {
  const found = new Set(known.filter(Boolean));
  for (const skill of TECH_DICTIONARY) {
    const pattern = new RegExp(`(^|[^a-z0-9+#.])${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9+#.]|$)`, "i");
    if (pattern.test(text)) found.add(skill);
  }
  return Array.from(found).slice(0, 24);
}

export function heuristicResumeAnalysis(content: string, targetRole: string): ResumeAnalysis {
  const skills = extractSkills(content);
  const hasMetrics = /\d+\s*(%|percent|x|k|m|users|ms|requests|hours)/i.test(content);
  const hasProjects = /(project|built|shipped|launched)/i.test(content);
  const hasEducation = /(education|bachelor|b\.?e\.?|b\.?tech|master|university|college)/i.test(content);
  const yearMatch = content.match(/(\d{1,2})\+?\s*(years|yrs)/i);
  const years = yearMatch ? Number(yearMatch[1]) : null;

  const strengths: string[] = [];
  const gaps: string[] = [];
  if (skills.length >= 6) strengths.push(`Broad technical surface: ${skills.slice(0, 6).join(", ")}.`);
  if (hasMetrics) strengths.push("Quantified outcomes are present — interviewers can anchor on real numbers.");
  if (hasProjects) strengths.push("Project work is described, which gives you concrete stories to tell.");
  if (!hasMetrics) gaps.push("No measurable outcomes. Add numbers to at least three bullets.");
  if (!hasProjects) gaps.push("No project or shipped-work section. Add two projects with impact.");
  if (!hasEducation) gaps.push("Education section is missing or unclear.");
  if (skills.length < 6) gaps.push(`Only ${skills.length} recognisable skills detected — list your stack explicitly.`);
  if (!/summary|profile|objective/i.test(content)) gaps.push("No summary line. Add a two-line positioning statement.");

  return {
    summary: `${skills.length} skills detected for a ${targetRole} target${years ? `, roughly ${years} years of experience` : ""}. ${
      hasMetrics ? "The resume uses quantified impact." : "The resume lacks quantified impact."
    }`,
    strengths: strengths.length ? strengths : ["Resume text parsed successfully."],
    gaps: gaps.length ? gaps : ["Strong structure — tailor keywords per application."],
    suggestedQuestions: [
      `Walk me through the impact you are most proud of as a ${targetRole}.`,
      skills.length
        ? `You list ${skills.slice(0, 3).join(", ")}. Describe the hardest problem you solved with ${skills[0]}.`
        : "Which technical skill on your resume is strongest, and what proves it?",
      "Tell me about a project on your resume that did not go to plan.",
    ],
    skills,
    yearsOfExperience: years,
    atsScore: Math.max(
      35,
      Math.min(
        96,
        46 + skills.length * 2 + (hasMetrics ? 12 : 0) + (hasProjects ? 6 : 0) + (hasEducation ? 5 : 0) + (years ? 4 : 0),
      ),
    ),
  };
}

export async function analyzeResumeSmart(input: {
  content: string;
  targetRole: string;
}): Promise<{ analysis: ResumeAnalysis; meta: GenerateMeta }> {
  const provider = getAiProvider();
  const local = heuristicResumeAnalysis(input.content, input.targetRole);
  if (!provider) return { analysis: local, meta: { provider: "local", model: "resume-analyzer-v1" } };

  try {
    const { data, provider: used, model } = await aiJson<Record<string, unknown>>({
      system:
        "You are an expert technical recruiter. You analyse resumes honestly and produce action-oriented feedback. Respond with a single JSON object only.",
      user: `Target role: ${input.targetRole}

Resume text:
"""
${input.content.slice(0, 6000)}
"""

Analyse it. Be specific and critical. atsScore 0-100 based on clarity, keywords, quantification and structure.
Return JSON exactly like:
{"summary":"...","strengths":["..."],"gaps":["..."],
 "suggestedQuestions":["interview question probing a resume claim"],
 "skills":["detected skills"],"yearsOfExperience":0,"atsScore":0}`,
      maxTokens: 1500,
    });

    const analysis: ResumeAnalysis = {
      summary: safeString(data.summary, local.summary, 1200),
      strengths: safeStringArray(data.strengths, 6).length ? safeStringArray(data.strengths, 6) : local.strengths,
      gaps: safeStringArray(data.gaps, 6).length ? safeStringArray(data.gaps, 6) : local.gaps,
      suggestedQuestions: safeStringArray(data.suggestedQuestions, 6).length
        ? safeStringArray(data.suggestedQuestions, 6)
        : local.suggestedQuestions,
      skills: safeStringArray(data.skills, 20).length ? safeStringArray(data.skills, 20) : local.skills,
      yearsOfExperience: data.yearsOfExperience == null ? local.yearsOfExperience : safeNumber(data.yearsOfExperience, 0, 0, 60),
      atsScore: data.atsScore == null ? local.atsScore : safeNumber(data.atsScore, local.atsScore ?? 50),
    };
    return { analysis, meta: { provider: used, model } };
  } catch (error) {
    console.error("[ai] resume analysis failed, using local analyzer:", error);
    return { analysis: local, meta: { provider: "local", model: "resume-analyzer-v1" } };
  }
}

/* ------------------------------------------------------------------ */
/* Job description analysis                                            */
/* ------------------------------------------------------------------ */

export function heuristicJobAnalysis(content: string, role: string, resumeSkills: string[]): JobAnalysis {
  const jdSkills = extractSkills(content);
  const missing = jdSkills.filter((skill) => !resumeSkills.some((own) => own.toLowerCase() === skill.toLowerCase()));
  const matched = jdSkills.filter((skill) => !missing.includes(skill));
  const seniority = /(principal|staff|lead)/i.test(content)
    ? "Lead / Staff"
    : /(senior|sr\.)/i.test(content)
      ? "Senior"
      : /(junior|graduate|intern|entry)/i.test(content)
        ? "Junior"
        : "Mid level";
  const responsibilities = content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => /^[-•*]\s+/.test(line) || /(responsib|you will|build|design|own|lead)/i.test(line))
    .map((line) => line.replace(/^[-•*]\s+/, "").slice(0, 180))
    .slice(0, 6);

  return {
    summary: `${role} role at ${seniority.toLowerCase()} level. ${jdSkills.length} skills requested; you match ${matched.length}.`,
    seniority,
    mustHaveSkills: jdSkills.slice(0, 8),
    niceToHaveSkills: jdSkills.slice(8, 14),
    responsibilities: responsibilities.length
      ? responsibilities
      : ["Deliver features end to end", "Collaborate across the product team", "Improve quality and reliability"],
    interviewThemes: [
      `Depth in ${jdSkills[0] ?? role}`,
      "Delivery under constraints",
      "Collaboration and ownership",
      "Trade-off reasoning",
    ],
    matchScore: jdSkills.length ? Math.round((matched.length / jdSkills.length) * 100) : null,
    missingSkills: missing.slice(0, 8),
    talkingPoints: missing.length
      ? missing.slice(0, 4).map((skill) => `Prepare a concrete story that shows transferable depth for ${skill}.`)
      : ["You match all listed skills — focus on quantifying impact."],
  };
}

export async function analyzeJobDescriptionSmart(input: {
  content: string;
  title: string;
  role: string;
  resumeSkills: string[];
  resumeText?: string | null;
}): Promise<{ analysis: JobAnalysis; meta: GenerateMeta }> {
  const provider = getAiProvider();
  const local = heuristicJobAnalysis(input.content, input.role, input.resumeSkills);
  if (!provider) return { analysis: local, meta: { provider: "local", model: "jd-analyzer-v1" } };

  try {
    const { data, provider: used, model } = await aiJson<Record<string, unknown>>({
      system:
        "You are a hiring manager and interview coach analysing a job description against a candidate profile. Be precise and evidence-based. Respond with a single JSON object only.",
      user: `Job title: ${input.title}
Target role: ${input.role}
Candidate skills: ${input.resumeSkills.join(", ") || "not provided"}
${input.resumeText ? `Candidate resume (truncated): ${input.resumeText.slice(0, 2000)}` : ""}

Job description:
"""
${input.content.slice(0, 6000)}
"""

Return JSON exactly like:
{"summary":"...","seniority":"...","mustHaveSkills":["..."],"niceToHaveSkills":["..."],
 "responsibilities":["..."],"interviewThemes":["topics they will probe"],
 "matchScore":0,"missingSkills":["..."],"talkingPoints":["how to prepare"]}`,
      maxTokens: 1700,
    });

    const analysis: JobAnalysis = {
      summary: safeString(data.summary, local.summary, 1200),
      seniority: safeString(data.seniority, local.seniority, 60),
      mustHaveSkills: safeStringArray(data.mustHaveSkills, 12).length
        ? safeStringArray(data.mustHaveSkills, 12)
        : local.mustHaveSkills,
      niceToHaveSkills: safeStringArray(data.niceToHaveSkills, 12),
      responsibilities: safeStringArray(data.responsibilities, 8).length
        ? safeStringArray(data.responsibilities, 8)
        : local.responsibilities,
      interviewThemes: safeStringArray(data.interviewThemes, 8).length
        ? safeStringArray(data.interviewThemes, 8)
        : local.interviewThemes,
      matchScore: data.matchScore == null ? local.matchScore : safeNumber(data.matchScore, local.matchScore ?? 50),
      missingSkills: safeStringArray(data.missingSkills, 10),
      talkingPoints: safeStringArray(data.talkingPoints, 6).length
        ? safeStringArray(data.talkingPoints, 6)
        : local.talkingPoints,
    };
    return { analysis, meta: { provider: used, model } };
  } catch (error) {
    console.error("[ai] JD analysis failed, using local analyzer:", error);
    return { analysis: local, meta: { provider: "local", model: "jd-analyzer-v1" } };
  }
}

/* ------------------------------------------------------------------ */
/* Question bank generation helpers                                    */
/* ------------------------------------------------------------------ */

export async function generateBankQuestionsSmart(input: {
  role: string;
  category: Category;
  count: number;
  skills?: string[];
  seed?: string;
}): Promise<{ questions: AiQuestion[]; meta: GenerateMeta }> {
  const local: { questions: AiQuestion[]; meta: GenerateMeta } = {
    questions: generateQuestionBankItems({
      role: input.role,
      category: input.category,
      count: input.count,
      skills: input.skills,
      seed: input.seed ?? `${Date.now()}`,
    }),
    meta: { provider: "local", model: "question-engine-v1" },
  };
  if (!getAiProvider()) return local;
  return generateQuestionsSmart({
    role: input.role,
    interviewType: input.category === "system-design" ? "system-design" : input.category,
    difficulty: "medium",
    count: input.count,
    skills: input.skills,
    seed: input.seed,
    focusAreas: [input.category],
  });
}
