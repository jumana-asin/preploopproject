"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui";
import { INTERVIEW_TYPES, type InterviewType } from "@/lib/format";

const ROLES = [
  "Frontend Engineer",
  "Backend Engineer",
  "Full-stack Engineer",
  "Software Engineer",
  "Data Analyst",
  "Data Scientist",
  "Product Manager",
  "UI/UX Designer",
  "DevOps Engineer",
];

const TYPE_META: Record<string, { title: string; description: string; icon: string }> = {
  mixed: { title: "Full loop", description: "Technical, behavioural and HR mixed", icon: "layers" },
  technical: { title: "Technical", description: "Fundamentals, debugging, stack depth", icon: "brain" },
  behavioral: { title: "Behavioural", description: "STAR stories, conflict, ownership", icon: "users" },
  hr: { title: "HR round", description: "Motivation, culture fit, expectations", icon: "shield" },
  "system-design": { title: "System design", description: "Architecture and trade-offs", icon: "grid" },
};

const FOCUS_AREAS = [
  "React",
  "TypeScript",
  "System architecture",
  "Debugging",
  "Performance",
  "Accessibility",
  "Testing",
  "Leadership",
  "Communication",
  "APIs",
  "Databases",
  "Cloud",
];

type ResumeOption = { id: string; title: string; targetRole: string; skills: string[] };
type JobOption = { id: string; title: string; company: string | null; role: string };

export default function NewInterviewForm({
  resumes,
  jobTargets,
  defaultRole,
  defaultType,
  defaultJobId,
  aiMode,
  aiProvider,
  defaultResumeId,
}: {
  resumes: ResumeOption[];
  jobTargets: JobOption[];
  defaultRole: string;
  defaultType: InterviewType;
  defaultJobId?: string;
  aiMode: "ai" | "local";
  aiProvider: string;
  defaultResumeId?: string;
}) {
  const router = useRouter();
  const [role, setRole] = useState(defaultRole);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<InterviewType>(
    (INTERVIEW_TYPES as readonly string[]).includes(defaultType) ? defaultType : "mixed",
  );
  const [difficulty, setDifficulty] = useState("medium");
  const [questionCount, setQuestionCount] = useState(5);
  const [resumeId, setResumeId] = useState(defaultResumeId ?? "");
  const [jobDescriptionId, setJobDescriptionId] = useState(defaultJobId ?? "");
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleFocus(area: string) {
    setFocusAreas((previous) =>
      previous.includes(area) ? previous.filter((entry) => entry !== area) : [...previous, area].slice(0, 5),
    );
  }

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          title: title.trim() || undefined,
          interviewType: type,
          difficulty,
          questionCount,
          resumeId: resumeId || null,
          jobDescriptionId: jobDescriptionId || null,
          focusAreas,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; session?: { id: string } };
      if (!response.ok || !data.session) throw new Error(data.error ?? "Could not create the interview.");
      router.push(`/dashboard/interviews/${data.session.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={start} className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <section className="surface-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[0.65rem] font-semibold text-white">1</span>
            Target role
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="role">
                Role you are interviewing for
              </label>
              <input
                id="role"
                className="input"
                list="role-options"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                placeholder="e.g. Frontend Engineer"
                required
              />
              <datalist id="role-options">
                {ROLES.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label" htmlFor="title">
                Session name <span className="font-normal normal-case tracking-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="title"
                className="input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Monday technical screen"
                maxLength={120}
              />
            </div>
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[0.65rem] font-semibold text-white">2</span>
            Round type
          </h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {INTERVIEW_TYPES.map((option) => {
              const meta = TYPE_META[option];
              const active = type === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-indigo-300 bg-indigo-50/70 ring-2 ring-indigo-100"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                      active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon name={meta.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">{meta.title}</span>
                    <span className="block text-[0.7rem] leading-snug text-slate-500">{meta.description}</span>
                  </span>
                  {active && <Icon name="check" className="ml-auto h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[0.65rem] font-semibold text-white">3</span>
            Difficulty & length
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <span className="field-label">Difficulty</span>
              <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
                {["easy", "medium", "hard"].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setDifficulty(option)}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold capitalize transition ${
                      difficulty === option ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="field-label">Questions</span>
              <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
                {[3, 5, 7].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setQuestionCount(option)}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      questionCount === option ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <span className="field-label">Focus areas <span className="font-normal normal-case tracking-normal text-slate-400">(up to 5)</span></span>
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_AREAS.map((area) => {
                const active = focusAreas.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleFocus(area)}
                    className={`chip ring-1 transition ${
                      active
                        ? "bg-indigo-600 text-white ring-indigo-600"
                        : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"
                    }`}
                  >
                    {active && <Icon name="check" className="h-2.5 w-2.5" />}
                    {area}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[0.65rem] font-semibold text-white">4</span>
            Job description
          </h2>
          <p className="mt-1.5 text-xs text-slate-500">
            Attach a saved job target and questions will be tailored to that exact posting, including the gaps you
            need to address.
          </p>
          <div className="mt-3">
            <select
              className="select"
              value={jobDescriptionId}
              onChange={(event) => setJobDescriptionId(event.target.value)}
            >
              <option value="">No job target — use my profile role</option>
              {jobTargets.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                  {job.company ? ` · ${job.company}` : ""}
                </option>
              ))}
            </select>
            {jobTargets.length === 0 && (
              <p className="mt-2 text-[0.7rem] text-slate-400">
                No job targets saved yet — add one from the Job targets page to unlock this.
              </p>
            )}
          </div>
        </section>

        <section className="surface-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[0.65rem] font-semibold text-white">5</span>
            Resume-based questions
          </h2>
          <p className="mt-1.5 text-xs text-slate-500">
            Attach a resume and the coach will probe the claims on it — metrics, projects and skills.
          </p>
          <div className="mt-3">
            <select className="select" value={resumeId} onChange={(event) => setResumeId(event.target.value)}>
              <option value="">No resume — role-based questions only</option>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.title}
                </option>
              ))}
            </select>
            {resumeId && (
              <div className="mt-2 flex flex-wrap gap-1">
                {(resumes.find((resume) => resume.id === resumeId)?.skills ?? []).slice(0, 8).map((skill) => (
                  <span key={skill} className="chip bg-slate-100 text-slate-600 ring-slate-200">
                    {skill}
                  </span>
                ))}
              </div>
            )}
            {resumes.length === 0 && (
              <p className="mt-2 text-[0.7rem] text-slate-400">
                No resumes uploaded yet — add one from the Resumes page to unlock resume probes.
              </p>
            )}
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="surface-card overflow-hidden">
          <div className="bg-[#0b1020] p-5 text-white">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-indigo-300">Session preview</p>
            <h3 className="mt-2 text-base font-semibold">{title.trim() || `${role} · ${TYPE_META[type].title}`}</h3>
            <p className="mt-1 text-xs text-slate-400">
              {questionCount} questions · {difficulty} · {TYPE_META[type].title}
            </p>
          </div>
          <div className="space-y-3 p-5 text-xs">
            <div className="flex items-start gap-2 text-slate-600">
              <Icon name="clock" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              About {Math.max(8, questionCount * 3)} minutes of answering
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <Icon name="sparkles" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              {aiMode === "ai" ? `Questions generated by ${aiProvider}` : "Questions from the built-in question engine"}
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <Icon name="target" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              Every answer scored on relevance, clarity, depth and structure
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <Icon name="file" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              {jobDescriptionId
                ? "Job-description targeted"
                : resumeId
                  ? "Resume probes included"
                  : "Role-based questions"}
            </div>
            {focusAreas.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {focusAreas.map((area) => (
                  <span key={area} className="chip bg-indigo-50 text-indigo-700 ring-indigo-100">{area}</span>
                ))}
              </div>
            )}
          </div>
          <div className="border-t border-slate-100 p-4">
            {error && (
              <p className="mb-3 rounded-lg bg-rose-50 px-2.5 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
                {error}
              </p>
            )}
            <button type="submit" disabled={loading} className="btn btn-primary w-full">
              {loading ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                  Generating questions…
                </>
              ) : (
                <>
                  <Icon name="sparkles" className="h-4 w-4" />
                  Start mock interview
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[0.68rem] text-slate-400">You can leave and resume any time.</p>
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Icon name="bulb" className="h-3.5 w-3.5 text-amber-500" />
            Interview day tip
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Write your answers the way you would say them out loud. The evaluation reads structure and specificity,
            not perfect grammar.
          </p>
        </div>
      </aside>
    </form>
  );
}
