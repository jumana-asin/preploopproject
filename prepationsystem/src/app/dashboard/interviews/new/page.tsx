import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import NewInterviewForm from "@/components/NewInterviewForm";
import { Icon } from "@/components/ui";
import { db } from "@/db";
import { jobDescriptions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";
import { INTERVIEW_TYPES, type InterviewType } from "@/lib/format";
import { getResumes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function NewInterviewPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; job?: string; resume?: string }>;
}) {
  const user = await requireUser();
  const [resumes, params, jobRows] = await Promise.all([
    getResumes(user.id),
    searchParams,
    db
      .select({ id: jobDescriptions.id, title: jobDescriptions.title, company: jobDescriptions.company, role: jobDescriptions.role })
      .from(jobDescriptions)
      .where(eq(jobDescriptions.userId, user.id))
      .orderBy(desc(jobDescriptions.createdAt)),
  ]);
  const ai = aiStatus();
  const defaultJobId = jobRows.some((job) => job.id === params.job) ? params.job : undefined;
  const defaultResumeId = resumes.some((resume) => resume.id === params.resume) ? params.resume : undefined;
  const defaultType = (INTERVIEW_TYPES as readonly string[]).includes(params.type ?? "")
    ? (params.type as InterviewType)
    : "mixed";

  return (
    <div className="space-y-5">
      <header>
        <Link href="/dashboard/interviews" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
          <Icon name="arrow-right" className="h-3 w-3 rotate-180" />
          Back to sessions
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Set up a mock interview</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          The coach builds questions from your role, round type and resume — then scores every answer.
        </p>
      </header>
      <NewInterviewForm
        jobTargets={jobRows}
        defaultJobId={defaultJobId}
        aiMode={ai.mode}
        aiProvider={ai.provider}
        defaultResumeId={defaultResumeId}
        resumes={resumes.map((resume) => ({
          id: resume.id,
          title: resume.title,
          targetRole: resume.targetRole,
          skills: resume.skills ?? [],
        }))}
        defaultRole={user.targetRole}
        defaultType={defaultType}
      />
    </div>
  );
}
