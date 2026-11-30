import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  evaluations,
  interviewQuestions,
  interviewSessions,
  questionBank,
  resumes,
  users,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { evaluateAnswer } from "@/lib/evaluator";
import { generateInterviewQuestions, generateQuestionBankItems } from "@/lib/questions";
import { heuristicJobAnalysis, heuristicResumeAnalysis } from "@/lib/ai-service";
import { followUp, jobDescriptions } from "@/db/schema";
import type { Difficulty, InterviewType } from "@/lib/format";
import { clamp } from "@/lib/format";

export const DEMO_EMAIL = "demo@preploop.ai";
export const DEMO_PASSWORD = "demo1234";

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days: number, hour = 18): Date {
  const date = new Date(Date.now() - days * DAY);
  date.setHours(hour, 15, 0, 0);
  return date;
}

function craftAnswer(points: string[], quality: number, variant: number): string {
  const metrics = [
    "cut the p95 response time by 38%",
    "reduced support tickets by roughly 25%",
    "raised our test coverage from 41% to 78%",
    "saved the team about six hours a week",
    "improved activation by 12% in one quarter",
  ];
  const metric = metrics[variant % metrics.length];

  if (quality < 0.4) {
    return `Um, I think I would basically just look at it and fix the issue. ${points[0]}. It was fine in the end, things kind of worked out and nobody complained. I guess I'd do the same again.`;
  }

  if (quality < 0.9) {
    return `Okay, so I'd start with ${points[0]}. Then I would also cover ${points[1] ?? points[0]}. In my last project I did something similar and it went well, though we did not really measure the outcome. The main thing is it kept the team moving and the work shipped on time.`;
  }

  if (quality < 1.6) {
    return `I'd structure this in three parts. First, ${points[0]}. Second, ${points[1] ?? points[0]} — I'd write that down so the team agrees on it. Then I'd ship the smallest version, measure it, and ${points[2] ?? "follow up with the stakeholders"}. Because we measured before and after, we ${metric}, and I documented the trade-off so the next person did not repeat the investigation.`;
  }

  return `Here's exactly how I handled this recently. The situation was a launch that was slipping, and I owned the fix. First, ${points[0]}. I shared a short write-up so the team could challenge my assumptions, then I ${points[1] ?? "narrowed the scope"}. Next, ${points[2] ?? "I validated the approach with a small experiment"}. Finally, ${points[3] ?? "I closed the loop with the people affected"}. The result was measurable: we ${metric}, and the approach became the default for the next two projects. The trade-off is speed versus thoroughness, and I'd make the same call again with the same guardrails in place.`;
}

async function seedUserData() {
  const created = await db
    .insert(users)
    .values({
      name: "Aarav Mehta",
      email: DEMO_EMAIL,
      passwordHash: hashPassword(DEMO_PASSWORD),
      role: "admin",
      targetRole: "Frontend Engineer",
      experienceLevel: "Mid level",
      weeklyGoal: 4,
      createdAt: daysAgo(48, 9),
    })
    .onConflictDoNothing({ target: users.email })
    .returning();

  const user = created[0];
  if (!user) return;

  const resumeRows = await db
    .insert(resumes)
    .values([
      {
        userId: user.id,
        title: "Frontend Engineer — primary resume",
        targetRole: "Frontend Engineer",
        isPrimary: true,
        skills: ["React", "Next.js", "TypeScript", "Tailwind", "Accessibility", "Performance", "Jest"],
        content: `AARAV MEHTA — Frontend Engineer
Summary: 4 years building product interfaces with React, Next.js and TypeScript. I care about performance budgets, accessible components and shipping measurable improvements.

Experience
- Frontend Engineer, Nimbus Labs (2023–now): Rebuilt the analytics dashboard in Next.js with a design-system driven component library. Cut p95 load time by 42% with route-level code splitting, image optimisation and a streaming data layer. Led accessibility remediation to WCAG 2.1 AA across 60+ screens.
- Frontend Engineer, Kettle (2021–2023): Shipped the checkout rewrite in React + TypeScript, raised test coverage from 38% to 81% with Jest and Playwright, and partnered with design to launch a token-based theming system.

Projects
- Pulse: real-time incident dashboard using websockets, Redis pub/sub and a virtualised table rendering 20k rows.
- A11y Lens: open-source Playwright helper that flags contrast and focus-order regressions in CI.

Skills: React, Next.js, TypeScript, Tailwind, Jest, Playwright, accessibility, web performance, REST, GraphQL basics.
Education: B.E. Computer Science, Pune Institute of Technology, 2021.`,
        createdAt: daysAgo(45, 10),
        updatedAt: daysAgo(6, 21),
      },
      {
        userId: user.id,
        title: "Full-stack Engineer — alternate resume",
        targetRole: "Full-stack Engineer",
        isPrimary: false,
        skills: ["Node.js", "PostgreSQL", "Docker", "AWS", "REST", "GraphQL", "Redis"],
        content: `AARAV MEHTA — Full-stack Engineer (alternate)
Summary: Product-minded engineer comfortable across React front ends and Node.js services. Built and operated APIs on PostgreSQL and AWS with Docker and CI/CD.

Experience
- Nimbus Labs: Designed a Node.js ingestion service handling 1.2M events/day on PostgreSQL with Redis caching, deployed to AWS ECS behind an ALB. Added OpenTelemetry traces and cut incident triage time in half.
- Kettle: Built GraphQL and REST endpoints for the storefront, introduced idempotency keys for payment retries, and wrote runbooks for on-call.

Skills: TypeScript, Node.js, Express, PostgreSQL, Redis, Docker, AWS, CI/CD, GraphQL, REST, observability.`,
        createdAt: daysAgo(30, 12),
        updatedAt: daysAgo(12, 9),
      },
    ])
    .returning();

  const primaryResume = resumeRows[0];

  // Backfill resume analysis for the seeded resumes so the UI shows real analysis output.
  for (const resume of resumeRows) {
    const analysis = heuristicResumeAnalysis(resume.content, resume.targetRole);
    await db
      .update(resumes)
      .set({ analysis, skills: analysis.skills, provider: "local" })
      .where(eq(resumes.id, resume.id));
  }
  primaryResume.skills = heuristicResumeAnalysis(primaryResume.content, primaryResume.targetRole).skills;

  // A saved job target with analysis, so the job-description workflow is populated.
  const demoJdText = `Senior Frontend Engineer — Nimbus Labs
We are hiring a Senior Frontend Engineer to own the analytics experience used by 40,000 customers.

Responsibilities
- Lead the architecture of our Next.js dashboard and design-system driven component library
- Own web performance budgets, core web vitals and accessibility to WCAG 2.1 AA
- Partner with design and product to ship measurable improvements every sprint
- Mentor two mid-level engineers and run frontend architecture reviews

Requirements
- 5+ years building production React and TypeScript applications
- Deep Next.js knowledge including routing, caching and server components
- Strong grasp of web performance, accessibility and testing with Jest and Playwright
- Experience with GraphQL, design systems and observability tooling

Nice to have
- Experience with Kubernetes deployments and CI/CD pipelines
- Prior work on data visualisation at scale`;
  const demoJdAnalysis = heuristicJobAnalysis(demoJdText, "Senior Frontend Engineer", primaryResume.skills);
  await db.insert(jobDescriptions).values({
    userId: user.id,
    title: "Senior Frontend Engineer — Nimbus Labs",
    company: "Nimbus Labs",
    role: "Senior Frontend Engineer",
    content: demoJdText,
    analysis: demoJdAnalysis,
    provider: "local",
    createdAt: daysAgo(8, 11),
    updatedAt: daysAgo(8, 11),
  });

  const bankSeeds = [
    ...generateQuestionBankItems({
      role: "Frontend Engineer",
      category: "technical",
      count: 4,
      skills: primaryResume.skills,
      seed: "bank-tech",
    }).map((item) => ({
      userId: user.id,
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      role: "Frontend Engineer",
      tags: ["React", "frontend"],
      expectedPoints: item.expectedPoints,
      source: "ai",
      notes: null as string | null,
      isSaved: true,
      createdAt: daysAgo(40, 11),
    })),
    ...generateQuestionBankItems({
      role: "Frontend Engineer",
      category: "behavioral",
      count: 3,
      seed: "bank-behav",
    }).map((item) => ({
      userId: user.id,
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      role: "Frontend Engineer",
      tags: ["STAR", "leadership"],
      expectedPoints: item.expectedPoints,
      source: "ai",
      notes: null as string | null,
      isSaved: true,
      createdAt: daysAgo(38, 16),
    })),
    ...generateQuestionBankItems({
      role: "Frontend Engineer",
      category: "hr",
      count: 3,
      seed: "bank-hr",
    }).map((item) => ({
      userId: user.id,
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      role: "Frontend Engineer",
      tags: ["culture", "motivation"],
      expectedPoints: item.expectedPoints,
      source: "ai",
      notes: null as string | null,
      isSaved: true,
      createdAt: daysAgo(35, 9),
    })),
    {
      userId: user.id,
      text: "Your resume mentions cutting p95 load time by 42%. Walk me through how you measured that and what the biggest win was.",
      category: "technical",
      difficulty: "medium",
      role: "Frontend Engineer",
      tags: ["resume", "performance", "React"],
      expectedPoints: [
        "define the metric and the measurement tooling",
        "establish a baseline before changing anything",
        "identify the largest contributor to the delay",
        "verify the improvement with real-user data",
      ],
      source: "resume",
      notes: "Interviewers love probing resume metrics. Have the baseline numbers ready.",
      isSaved: true,
      createdAt: daysAgo(20, 14),
    },
    {
      userId: user.id,
      text: "You built an accessibility helper called A11y Lens. Why was that problem worth solving, and who used it?",
      category: "behavioral",
      difficulty: "easy",
      role: "Frontend Engineer",
      tags: ["resume", "accessibility", "ownership"],
      expectedPoints: [
        "the user pain behind the project",
        "your specific role and scope",
        "adoption or impact numbers",
        "what you would improve next",
      ],
      source: "resume",
      notes: null as string | null,
      isSaved: true,
      createdAt: daysAgo(16, 10),
    },
    {
      userId: user.id,
      text: "Tell me about a time you had to push back on a product deadline for quality reasons.",
      category: "behavioral",
      difficulty: "medium",
      role: "Frontend Engineer",
      tags: ["conflict", "prioritisation"],
      expectedPoints: [
        "the situation and what was at risk",
        "how you framed the trade-off with data",
        "the decision that was made",
        "the relationship afterwards",
      ],
      source: "manual",
      notes: "Rehearse with a real example from the checkout rewrite.",
      isSaved: false,
      createdAt: daysAgo(9, 19),
    },
  ];

  await db.insert(questionBank).values(bankSeeds);

  const sessionPlan: {
    title: string;
    role: string;
    type: InterviewType;
    difficulty: Difficulty;
    count: number;
    daysAgo: number;
    quality: number;
    focusAreas: string[];
    resumeId: string | null;
    status: "completed" | "in_progress";
  }[] = [
    {
      title: "First frontend screen",
      role: "Frontend Engineer",
      type: "technical",
      difficulty: "medium",
      count: 4,
      daysAgo: 34,
      quality: 0.2,
      focusAreas: ["React", "Debugging"],
      resumeId: null,
      status: "completed",
    },
    {
      title: "HR round practice",
      role: "Frontend Engineer",
      type: "hr",
      difficulty: "easy",
      count: 4,
      daysAgo: 27,
      quality: 0.7,
      focusAreas: ["Motivation", "Culture fit"],
      resumeId: null,
      status: "completed",
    },
    {
      title: "Behavioral deep dive",
      role: "Frontend Engineer",
      type: "behavioral",
      difficulty: "medium",
      count: 5,
      daysAgo: 19,
      quality: 1.1,
      focusAreas: ["STAR stories", "Conflict"],
      resumeId: primaryResume.id,
      status: "completed",
    },
    {
      title: "Full loop simulation",
      role: "Frontend Engineer",
      type: "mixed",
      difficulty: "medium",
      count: 5,
      daysAgo: 11,
      quality: 1.7,
      focusAreas: ["React", "Behavioural", "System design"],
      resumeId: primaryResume.id,
      status: "completed",
    },
    {
      title: "Senior frontend final round",
      role: "Senior Frontend Engineer",
      type: "mixed",
      difficulty: "hard",
      count: 5,
      daysAgo: 4,
      quality: 2.1,
      focusAreas: ["Architecture", "Leadership", "Performance"],
      resumeId: primaryResume.id,
      status: "completed",
    },
    {
      title: "System design warm-up",
      role: "Senior Frontend Engineer",
      type: "system-design",
      difficulty: "hard",
      count: 4,
      daysAgo: 0,
      quality: 0,
      focusAreas: ["Scalability", "Caching"],
      resumeId: primaryResume.id,
      status: "in_progress",
    },
  ];

  for (const [index, plan] of sessionPlan.entries()) {
    const startedAt = daysAgo(plan.daysAgo, 17);
    const generated = generateInterviewQuestions({
      role: plan.role,
      interviewType: plan.type,
      difficulty: plan.difficulty,
      count: plan.count,
      skills: primaryResume.skills,
      seed: `seed-${index}`,
    });

    const sessionRows = await db
      .insert(interviewSessions)
      .values({
        userId: user.id,
        resumeId: plan.resumeId,
        title: plan.title,
        role: plan.role,
        interviewType: plan.type,
        difficulty: plan.difficulty,
        status: plan.status,
        focusAreas: plan.focusAreas,
        questionCount: generated.length,
        createdAt: startedAt,
      })
      .returning();
    const session = sessionRows[0];

    const questionRows = await db
      .insert(interviewQuestions)
      .values(
        generated.map((question, position) => ({
          sessionId: session.id,
          position,
          text: question.text,
          category: question.category,
          difficulty: question.difficulty,
          expectedPoints: question.expectedPoints,
          createdAt: startedAt,
        })),
      )
      .returning();

    if (plan.status !== "completed") continue;

    let scoreSum = 0;
    for (const [qIndex, question] of questionRows.entries()) {
      const quality = clamp(plan.quality * 100 + qIndex * 2, 0, 100) / 100;
      const answer = craftAnswer(generated[qIndex].expectedPoints, quality, qIndex + index);
      const answeredAt = new Date(startedAt.getTime() + (qIndex + 1) * 7 * 60 * 1000);
      const result = evaluateAnswer(generated[qIndex], answer);

      await db
        .update(interviewQuestions)
        .set({ userAnswer: answer, answeredAt, answerSeconds: 75 + qIndex * 12 })
        .where(eq(interviewQuestions.id, question.id));

      const evalRows = await db.insert(evaluations).values({
        questionId: question.id,
        sessionId: session.id,
        overall: result.overall,
        relevance: result.relevance,
        clarity: result.clarity,
        depth: result.depth,
        structure: result.structure,
        summary: result.summary,
        strengths: result.strengths,
        improvements: result.improvements,
        modelAnswer: result.modelAnswer,
        keywordsHit: result.keywordsHit,
        keywordsMissing: result.keywordsMissing,
        createdAt: answeredAt,
      }).returning({ id: evaluations.id });
      scoreSum += result.overall;

      // Seed one AI follow-up per session so the report shows the follow-up flow.
      if (qIndex === 0 && evalRows[0]) {
        const followUpQuestion =
          generated[qIndex].category === "behavioral" || generated[qIndex].category === "hr"
            ? "You described the outcome — what specifically did you do that your teammates could not have done, and how did you measure it?"
            : "What was the strongest alternative you rejected here, and what evidence made you choose this approach?";
        const followUpOutcomes = [
          "cut p95 response time by 38%",
          "reduced support tickets by roughly 25%",
          "raised test coverage from 41% to 78%",
          "improved activation by 12% in one quarter",
        ];
        const followUpAnswer = `I owned the decision end to end. I wrote a one-page comparison of the two options, shared it with the team for challenge, then implemented the smaller version behind a flag. We measured the before and after: ${followUpOutcomes[index % followUpOutcomes.length]}. The alternative was rejected because it added operational complexity we could not support on-call.`;
        const followUpEval = evaluateAnswer(
          {
            text: followUpQuestion,
            category: generated[qIndex].category,
            difficulty: generated[qIndex].difficulty,
            expectedPoints: [
              "a direct answer showing personal ownership",
              "specific evidence and measurement",
              "the alternative and why it was rejected",
              "the outcome",
            ],
          },
          followUpAnswer,
        );
        await db.insert(followUp).values({
          evaluationId: evalRows[0].id,
          sessionId: session.id,
          question: followUpQuestion,
          answer: followUpAnswer,
          answerSeconds: 48,
          score: followUpEval.overall,
          summary: followUpEval.summary,
          strengths: followUpEval.strengths,
          improvements: followUpEval.improvements,
          provider: "local",
          createdAt: new Date(answeredAt.getTime() + 3 * 60 * 1000),
        });
      }
    }

    const overall = Math.round(scoreSum / questionRows.length);
    await db
      .update(interviewSessions)
      .set({
        overallScore: overall,
        readinessScore: clamp(overall * 0.86 + index * 1.6 + 6),
        completedAt: new Date(startedAt.getTime() + 42 * 60 * 1000),
      })
      .where(eq(interviewSessions.id, session.id));
  }
}

let seedPromise: Promise<void> | null = null;
let seedError: string | null = null;

export function seedHealth(): { attempted: boolean; error: string | null } {
  return { attempted: seedPromise !== null, error: seedError };
}

export function ensureSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedUserData()
      .then(() => {
        seedError = null;
      })
      .catch((error: unknown) => {
        seedPromise = null;
        seedError = error instanceof Error ? error.message : String(error);
        console.error("[seed] failed:", seedError);
      });
  }
  return seedPromise;
}

/**
 * Every new account starts with a small, role-specific starter question bank so the
 * workspace is never an empty shell. No fabricated performance data is created.
 */
export async function provisionNewUser(userId: string, targetRole: string): Promise<void> {
  const existing = await db
    .select({ id: questionBank.id })
    .from(questionBank)
    .where(eq(questionBank.userId, userId))
    .limit(1);
  if (existing.length) return;

  const seeds = [
    ...generateQuestionBankItems({ role: targetRole, category: "technical", count: 2, seed: `starter-t-${userId}` }),
    ...generateQuestionBankItems({ role: targetRole, category: "behavioral", count: 2, seed: `starter-b-${userId}` }),
    ...generateQuestionBankItems({ role: targetRole, category: "hr", count: 1, seed: `starter-h-${userId}` }),
  ];

  await db.insert(questionBank).values(
    seeds.map((item) => ({
      userId,
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      role: targetRole,
      tags: ["starter", item.category],
      expectedPoints: item.expectedPoints,
      source: "starter",
      provider: "local",
      notes: "Starter question added when you created your workspace. Edit or delete it freely.",
      isSaved: true,
    })),
  );
}
