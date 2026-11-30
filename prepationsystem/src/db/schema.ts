import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("user"),
    targetRole: text("target_role").notNull().default("Software Engineer"),
    experienceLevel: text("experience_level").notNull().default("Entry level"),
    weeklyGoal: integer("weekly_goal").notNull().default(3),
    onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("users_role_idx").on(table.role)],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("auth_sessions_user_idx").on(table.userId)],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("password_reset_token_hash_idx").on(table.tokenHash)],
);

export const resumes = pgTable(
  "resumes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    targetRole: text("target_role").notNull().default("Software Engineer"),
    content: text("content").notNull(),
    skills: jsonb("skills").$type<string[]>().notNull().default([]),
    analysis: jsonb("analysis").$type<ResumeAnalysis | null>(),
    provider: text("provider").notNull().default("local"),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    mimeType: text("mime_type"),
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("resumes_user_idx").on(table.userId)],
);

export type ResumeAnalysis = {
  summary: string;
  strengths: string[];
  gaps: string[];
  suggestedQuestions: string[];
  skills: string[];
  yearsOfExperience: number | null;
  atsScore: number | null;
};

export const jobDescriptions = pgTable(
  "job_descriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    company: text("company"),
    role: text("role").notNull().default("Software Engineer"),
    content: text("content").notNull(),
    analysis: jsonb("analysis").$type<JobAnalysis | null>(),
    provider: text("provider").notNull().default("local"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("job_descriptions_user_idx").on(table.userId)],
);

export type JobAnalysis = {
  summary: string;
  seniority: string;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  responsibilities: string[];
  interviewThemes: string[];
  matchScore: number | null;
  missingSkills: string[];
  talkingPoints: string[];
};

export const questionBank = pgTable(
  "question_bank",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    category: text("category").notNull().default("technical"),
    difficulty: text("difficulty").notNull().default("medium"),
    role: text("role").notNull().default("Software Engineer"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    expectedPoints: jsonb("expected_points").$type<string[]>().notNull().default([]),
    source: text("source").notNull().default("ai"),
    provider: text("provider").notNull().default("local"),
    notes: text("notes"),
    isSaved: boolean("is_saved").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("question_bank_user_idx").on(table.userId)],
);

export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "set null" }),
    jobDescriptionId: uuid("job_description_id").references(() => jobDescriptions.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    role: text("role").notNull(),
    interviewType: text("interview_type").notNull().default("mixed"),
    difficulty: text("difficulty").notNull().default("medium"),
    status: text("status").notNull().default("in_progress"),
    focusAreas: jsonb("focus_areas").$type<string[]>().notNull().default([]),
    questionCount: integer("question_count").notNull().default(5),
    overallScore: integer("overall_score"),
    readinessScore: integer("readiness_score"),
    provider: text("provider").notNull().default("local"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [index("interview_sessions_user_idx").on(table.userId)],
);

export const interviewQuestions = pgTable(
  "interview_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(1),
    text: text("text").notNull(),
    category: text("category").notNull().default("technical"),
    difficulty: text("difficulty").notNull().default("medium"),
    expectedPoints: jsonb("expected_points").$type<string[]>().notNull().default([]),
    userAnswer: text("user_answer"),
    answerSeconds: integer("answer_seconds"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("interview_questions_session_idx").on(table.sessionId)],
);

export const evaluations = pgTable(
  "evaluations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => interviewQuestions.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    overall: integer("overall").notNull(),
    relevance: integer("relevance").notNull(),
    clarity: integer("clarity").notNull(),
    depth: integer("depth").notNull(),
    structure: integer("structure").notNull(),
    summary: text("summary").notNull(),
    strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
    improvements: jsonb("improvements").$type<string[]>().notNull().default([]),
    modelAnswer: text("model_answer").notNull(),
    keywordsHit: jsonb("keywords_hit").$type<string[]>().notNull().default([]),
    keywordsMissing: jsonb("keywords_missing").$type<string[]>().notNull().default([]),
    provider: text("provider").notNull().default("local"),
    model: text("model"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("evaluations_question_id_unique").on(table.questionId)],
);

export const followUp = pgTable("follow_ups", {
  id: uuid("id").primaryKey().defaultRandom(),
  evaluationId: uuid("evaluation_id")
    .notNull()
    .references(() => evaluations.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => interviewSessions.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: text("answer"),
  answerSeconds: integer("answer_seconds"),
  score: integer("score"),
  summary: text("summary"),
  strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
  improvements: jsonb("improvements").$type<string[]>().notNull().default([]),
  provider: text("provider").notNull().default("local"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Resume = typeof resumes.$inferSelect;
export type JobDescription = typeof jobDescriptions.$inferSelect;
export type QuestionBankItem = typeof questionBank.$inferSelect;
export type InterviewSession = typeof interviewSessions.$inferSelect;
export type InterviewQuestion = typeof interviewQuestions.$inferSelect;
export type Evaluation = typeof evaluations.$inferSelect;
export type FollowUp = typeof followUp.$inferSelect;
