import { desc, eq } from "drizzle-orm";
import JobTargetsView from "@/components/JobTargetsView";
import { Icon } from "@/components/ui";
import { db } from "@/db";
import { jobDescriptions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";

export const dynamic = "force-dynamic";

export default async function JobDescriptionsPage() {
  const user = await requireUser();
  const rows = await db
    .select()
    .from(jobDescriptions)
    .where(eq(jobDescriptions.userId, user.id))
    .orderBy(desc(jobDescriptions.createdAt));
  const ai = aiStatus();

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Job targets</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Prepare for a specific job</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Paste a job description to see the skills they require, how well your resume matches, and the questions
          you should expect.
        </p>
      </header>

      <div
        className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs ring-1 ${
          ai.mode === "ai"
            ? "bg-emerald-50 text-emerald-800 ring-emerald-100"
            : "bg-amber-50 text-amber-800 ring-amber-100"
        }`}
      >
        <Icon name={ai.mode === "ai" ? "check" : "alert"} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {ai.mode === "ai"
            ? `Analysed by ${ai.provider} (${ai.model}).`
            : "No AI provider is configured, so analysis uses the built-in local engine. Set OPENAI_API_KEY (or ANTHROPIC_API_KEY / GEMINI_API_KEY) to enable AI analysis."}
        </span>
      </div>

      <JobTargetsView
        defaultRole={user.targetRole}
        initialItems={rows.map((row) => ({
          id: row.id,
          title: row.title,
          company: row.company,
          role: row.role,
          content: row.content,
          provider: row.provider,
          createdAt: row.createdAt.toISOString(),
          analysis: row.analysis ?? null,
        }))}
      />
    </div>
  );
}
