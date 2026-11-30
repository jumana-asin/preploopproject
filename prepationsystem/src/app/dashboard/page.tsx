import Link from "next/link";
import { Badge, CategoryBars, EmptyState, Icon, MetricBar, ScoreRing, StatCard, TrendChart } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";
import { formatShortDate, label, relativeTime, scoreBand } from "@/lib/format";
import { getAnalytics, getQuestionBank, getResumes } from "@/lib/queries";

export const dynamic = "force-dynamic";

const FOCUS_TIPS: Record<string, string> = {
  technical: "Say the trade-off out loud. Interviewers cannot hear reasoning you keep in your head.",
  behavioral: "Use STAR, then close with the measurable result. Two minutes maximum.",
  hr: "Anchor motivation in the company's actual product — not in what you want to learn.",
  "system-design": "Start with requirements and scale numbers before drawing components.",
};

export default async function DashboardPage() {
  const user = await requireUser();
  const [analytics, questions, resumes] = await Promise.all([
    getAnalytics(user.id),
    getQuestionBank(user.id),
    getResumes(user.id),
  ]);

  const ai = aiStatus();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user.name.split(" ")[0];
  const band = scoreBand(analytics.readiness);
  const activeSession = analytics.inProgress;
  const recent = analytics.sessions.slice(0, 4);
  const weakestDimension = [...analytics.dimensions].sort((a, b) => a.average - b.average)[0];
  const goalProgress = Math.min(100, Math.round((analytics.sessions.filter((session) => {
    const date = session.completedAt ?? session.createdAt;
    return Date.now() - new Date(date).getTime() < 7 * 24 * 60 * 60 * 1000 && session.status === "completed";
  }).length / Math.max(1, user.weeklyGoal)) * 100));

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">
              {greeting}, {firstName}
            </p>
            <span
              className={`chip ring-1 ${
                ai.mode === "ai"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  : "bg-slate-100 text-slate-500 ring-slate-200"
              }`}
              title={
                ai.mode === "ai"
                  ? `AI generation and scoring via ${ai.provider} (${ai.model})`
                  : "No AI provider configured — using the built-in local engine"
              }
            >
              <Icon name={ai.mode === "ai" ? "sparkles" : "brain"} className="h-2.5 w-2.5" />
              {ai.mode === "ai" ? `AI · ${ai.provider}` : "Local engine"}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[1.75rem]">
            Your interview readiness
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {analytics.completedCount > 0
              ? `${analytics.completedCount} mock${analytics.completedCount === 1 ? "" : "s"} completed · ${analytics.totalAnswers} answers evaluated · targeting ${user.targetRole}`
              : `You are targeting ${user.targetRole}. Run your first mock to unlock your readiness score.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/dashboard/progress" className="btn btn-secondary">
            <Icon name="trend" className="h-4 w-4" />
            Performance
          </Link>
          <Link href="/dashboard/interviews/new" className="btn btn-primary">
            <Icon name="plus" className="h-4 w-4" />
            New mock
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="surface-card overflow-hidden">
            <div className="relative overflow-hidden bg-[#0b1020] p-5 text-white sm:p-6">
              <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-500/25 blur-3xl" />
              <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div className="max-w-md">
                  <span className="chip bg-white/10 text-indigo-200 ring-1 ring-white/10">
                    <Icon name="sparkles" className="h-3 w-3" />
                    {activeSession ? "Session in progress" : "AI coach ready"}
                  </span>
                  <h2 className="mt-3 text-lg font-semibold tracking-tight sm:text-xl">
                    {activeSession ? activeSession.title : "Build your next interview rep"}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {activeSession
                      ? `${activeSession.answered} of ${activeSession.questionCount} questions answered. The coach scores each answer as you go.`
                      : `A ${user.experienceLevel.toLowerCase()} ${user.targetRole} mock takes about 12 minutes. Questions adapt to your resume and past weak spots.`}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link
                      href={activeSession ? `/dashboard/interviews/${activeSession.id}` : "/dashboard/interviews/new"}
                      className="btn btn-primary btn-sm"
                    >
                      <Icon name="play" className="h-3.5 w-3.5" />
                      {activeSession ? "Continue session" : "Start mock interview"}
                    </Link>
                    {activeSession && (
                      <Link href="/dashboard/interviews/new" className="btn btn-sm border-white/15 bg-white/10 text-white hover:bg-white/15">
                        Start a fresh one
                      </Link>
                    )}
                  </div>
                </div>
                <div className="shrink-0">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur">
                    <ScoreRing score={analytics.readiness} size={112} stroke={9} caption={band.label} />
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 sm:grid-cols-4">
              {analytics.dimensions.map((dimension) => (
                <div key={dimension.key} className="px-4 py-3">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">{dimension.label}</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900">{dimension.average || "—"}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard label="Mocks" value={analytics.completedCount} sub="Completed sessions" icon="mic" />
            <StatCard
              label="Avg score"
              value={analytics.averageScore ? `${analytics.averageScore}` : "—"}
              sub={analytics.improvement !== 0 ? `${analytics.improvement > 0 ? "+" : ""}${analytics.improvement} since first` : "Across all rounds"}
              icon="target"
              tone="violet"
            />
            <StatCard label="Answers" value={analytics.totalAnswers} sub="Scored by AI coach" icon="brain" tone="emerald" />
            <StatCard
              label="Streak"
              value={`${analytics.streak}d`}
              sub={`${questions.length} questions saved`}
              icon="flame"
              tone="amber"
            />
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Score trend</h2>
                <p className="text-xs text-slate-500">Overall interview score per completed session</p>
              </div>
              <Badge className={analytics.improvement >= 0 ? "bg-emerald-50 text-emerald-700 ring-emerald-100" : "bg-rose-50 text-rose-700 ring-rose-100"}>
                <Icon name={analytics.improvement >= 0 ? "trend" : "alert"} className="h-3 w-3" />
                {analytics.improvement > 0 ? "+" : ""}
                {analytics.improvement} pts
              </Badge>
            </div>
            <div className="mt-3">
              <TrendChart data={analytics.trend} />
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent sessions</h2>
              <Link href="/dashboard/interviews" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                View all
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon="mic"
                  title="No mock interviews yet"
                  description="Create your first AI mock interview and get scored feedback on every answer."
                  action={
                    <Link href="/dashboard/interviews/new" className="btn btn-primary btn-sm">
                      <Icon name="plus" className="h-3.5 w-3.5" />
                      Start a mock
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {recent.map((session) => (
                  <li key={session.id}>
                    <Link
                      href={`/dashboard/interviews/${session.id}`}
                      className="flex items-center gap-3 rounded-xl px-1 py-3 transition hover:bg-slate-50"
                    >
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                          session.status === "completed" ? "bg-indigo-50 text-indigo-600" : "bg-amber-50 text-amber-600"
                        }`}
                      >
                        <Icon name={session.status === "completed" ? "check" : "play"} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{session.title}</p>
                        <p className="text-xs text-slate-500">
                          {label(session.interviewType)} · {session.answered}/{session.questionCount} answered ·{" "}
                          {relativeTime(session.completedAt ?? session.createdAt)}
                        </p>
                      </div>
                      {session.status === "completed" && typeof session.overallScore === "number" ? (
                        <span className={`text-sm font-semibold ${scoreBand(session.overallScore).tone}`}>
                          {session.overallScore}
                        </span>
                      ) : (
                        <Badge className="bg-amber-50 text-amber-700 ring-amber-100">In progress</Badge>
                      )}
                      <Icon name="chevron-right" className="h-4 w-4 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Readiness score</h2>
              <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Live</Badge>
            </div>
            <div className="mt-3 flex flex-col items-center">
              <ScoreRing score={analytics.readiness} size={148} stroke={12} caption={band.label} />
              <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
                {analytics.readiness >= 80
                  ? "You are interview-ready for this role. Keep sharp with one maintenance mock a week."
                  : analytics.readiness >= 60
                    ? "Close. Tighten the weakest dimension below and you will clear the bar."
                    : "Consistent reps will move this fast. Two mocks a week is the sweet spot."}
              </p>
            </div>
            <div className="mt-4 space-y-3">
              <MetricBar label="Weekly goal" value={goalProgress} hint={`${user.weeklyGoal} completed mocks per week`} />
              {analytics.dimensions.map((dimension) => (
                <MetricBar key={dimension.key} label={dimension.label} value={dimension.average} />
              ))}
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-50 text-violet-600">
                <Icon name="bulb" className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold text-slate-900">Coach insights</h2>
            </div>
            {analytics.categories.length ? (
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Prioritise</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {analytics.weakest.map((entry) => label(entry)).join(" & ") || "—"}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {FOCUS_TIPS[analytics.weakest[0]] ?? "Keep practising consistently."}
                  </p>
                  <Link
                    href={`/dashboard/interviews/new?type=${analytics.weakest[0] ?? "mixed"}`}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Practise this round
                    <Icon name="arrow-right" className="h-3 w-3" />
                  </Link>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Biggest lever</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {weakestDimension
                      ? `${weakestDimension.label} is your lowest dimension at ${weakestDimension.average}. Fixing one answer habit usually lifts it 10+ points.`
                      : "Answer a question to unlock dimension-level coaching."}
                  </p>
                </div>
                <div>
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Strongest</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {analytics.strongest.map((entry) => label(entry)).join(" & ") || "—"}
                  </p>
                </div>
                <CategoryBars categories={analytics.categories} />
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Complete a mock interview to unlock personalised insights and category breakdowns.
              </p>
            )}
          </div>

          <div className="surface-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Prep assets</h2>
            <div className="mt-3 space-y-2">
              <Link
                href="/dashboard/resumes"
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Icon name="file" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">{resumes.length} resume{resumes.length === 1 ? "" : "s"}</p>
                  <p className="text-[0.7rem] text-slate-500">Powers resume-based questions</p>
                </div>
                <Icon name="chevron-right" className="h-4 w-4 text-slate-300" />
              </Link>
              <Link
                href="/dashboard/questions"
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon name="library" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">{questions.length} saved questions</p>
                  <p className="text-[0.7rem] text-slate-500">Your personal question bank</p>
                </div>
                <Icon name="chevron-right" className="h-4 w-4 text-slate-300" />
              </Link>
              <Link
                href="/dashboard/job-descriptions"
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-rose-50 text-rose-600">
                  <Icon name="target" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Job targets</p>
                  <p className="text-[0.7rem] text-slate-500">Paste a JD, get match + questions</p>
                </div>
                <Icon name="chevron-right" className="h-4 w-4 text-slate-300" />
              </Link>
              <Link
                href="/dashboard/progress"
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-50 text-violet-600">
                  <Icon name="trend" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Performance report</p>
                  <p className="text-[0.7rem] text-slate-500">
                    {analytics.completedCount ? `Last session ${formatShortDate(analytics.sessions[0]?.completedAt ?? analytics.sessions[0]?.createdAt)}` : "No sessions yet"}
                  </p>
                </div>
                <Icon name="chevron-right" className="h-4 w-4 text-slate-300" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
