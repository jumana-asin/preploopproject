import ResumeManager from "@/components/ResumeManager";
import { requireUser } from "@/lib/auth";
import { getResumes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ResumesPage() {
  const user = await requireUser();
  const resumes = await getResumes(user.id);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Resumes</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Your interview ammunition</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Keep your resume current — it powers the resume-based questions and the claims the coach will probe.
        </p>
      </header>
      <ResumeManager
        targetRole={user.targetRole}
        initialResumes={resumes.map((resume) => ({
          id: resume.id,
          title: resume.title,
          targetRole: resume.targetRole,
          content: resume.content,
          skills: resume.skills ?? [],
          analysis: resume.analysis ?? null,
          provider: resume.provider,
          fileName: resume.fileName,
          fileSize: resume.fileSize,
          isPrimary: resume.isPrimary,
          updatedAt: resume.updatedAt.toISOString(),
          usageCount: resume.usageCount,
        }))}
      />
    </div>
  );
}
