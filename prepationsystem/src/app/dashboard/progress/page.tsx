import Link from "next/link";
import {
  Badge,
  CategoryBars,
  EmptyState,
  Icon,
  MetricBar,
  ScoreRing,
  StatCard,
  TrendChart,
} from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { relativeTime, scoreBand } from "@/lib/format";
import { getAnalytics, getRecentEvaluations } from "@/lib/queries";

export const dynamic = "force-dynamic";

const CATEGORY_ADVICE: Record<string, string> = {
  technical: "Rehearse the three questions you fear most. Say the trade-off out loud and quantify the result.",
  behavioral: "Write six STAR stories that can flex across conflict, failure, impact and leadership prompts.",
  hr: "Research the company's last two product launches. Tie your motivation to something concrete.",
  "system-design": "Practise requirements → scale numbers → components → trade-offs, in that order.",
};

export default async function ProgressPage() {
  const user = await requireUser();
  const [analytics, weakAnswers] = await Promise.all([getAnalytics(user.id), getRecentEvaluations(user.id, 5)]);
  const band = scoreBand(analytics.readiness);
  const best = analytics.sessions
    .filter((session) => session.status === "completed" && typeof session.overallScore === "number")
    .sort((a, b) => (b.overallScore ?? 0) - (a.overallScore ?? 0))[0];

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Performance</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Track the improvement, not the nerves</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {analytics.completedCount
              ? `${analytics.completedCount} completed mock interviews · ${analytics.totalAnswers} answers scored by the AI coach.`
              : "Run a mock interview to start building your performance record."}
          </p>
        </div>
        <Link href="/dashboard/interviews/new" className="btn btn-primary">
          <Icon name="plus" className="h-4 w-4" />
          New mock
        </Link>
      </header>

      {analytics.completedCount === 0 ? (
        <EmptyState
          icon="trend"
          title="No performance data yet"
          description="Your readiness score, dimension averages and trend line all unlock after your first completed mock interview."
          action={
            <Link href="/dashboard/interviews/new" className="btn btn-primary btn-sm">
              Start your first mock
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Readiness" value={`${analytics.readiness}%`} sub={band.label} icon="shield" tone="violet" />
            <StatCard
              label="Average score"
              value={analytics.averageScore}
              sub={`${analytics.improvement >= 0 ? "+" : ""}${analytics.improvement} vs first session`}
              icon="target"
            />
            <StatCard label="Answers" value={analytics.totalAnswers} sub="Evaluated by AI coach" icon="brain" tone="emerald" />
            <StatCard label="Streak" value={`${analytics.streak}d`} sub="Consecutive practice days" icon="flame" tone="amber" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <section className="surface-card p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Score trajectory</h2>
                    <p className="text-xs text-slate-500">Overall score from each completed session</p>
                  </div>
                  {best && (
                    <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-100">
                      Best: {best.overallScore} · {best.title}
                    </Badge>
                  )}
                </div>
                <div className="mt-3">
                  <TrendChart data={analytics.trend} />
                </div>
              </section>

              <section className="surface-card p-5">
                <h2 className="text-sm font-semibold text-slate-900">Session history</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[0.65rem] uppercase tracking-[0.08em] text-slate-400">
                        <th className="pb-2 pr-3 font-semibold">Session</th>
                        <th className="pb-2 pr-3 font-semibold">Round</th>
                        <th className="pb-2 pr-3 font-semibold">Answered</th>
                        <th className="pb-2 pr-3 font-semibold">Score</th>
                        <th className="pb-2 font-semibold">Readiness</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {analytics.sessions.map((session) => (
                        <tr key={session.id} className="align-middle">
                          <td className="py-2.5 pr-3">
                            <Link href={`/dashboard/interviews/${session.id}`} className="font-medium text-slate-800 hover:text-indigo-600">
                              {session.title}
                            </Link>
                            <p className="text-[0.65rem] text-slate-400">{relativeTime(session.completedAt ?? session.createdAt)}</p>
                          </td>
                          <td className="py-2.5 pr-3 capitalize text-slate-500">{session.interviewType.replace("-", " ")}</td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {session.answered}/{session.questionCount}
                          </td>
                          <td className="py-2.5 pr-3">
                            {typeof session.overallScore === "number" ? (
                              <span className={`font-semibold ${scoreBand(session.overallScore).tone}`}>{session.overallScore}</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5">
                            {typeof session.readinessScore === "number" ? (
                              <span className="font-medium text-slate-600">{session.readinessScore}%</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="surface-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Answers to revisit</h2>
                  <Link href="/dashboard/interviews" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                    All sessions
                  </Link>
                </div>
                <ul className="mt-3 space-y-2">
                  {weakAnswers.map((answer) => (
                    <li key={answer.id}>
                      <Link
                        href={`/dashboard/interviews/${answer.sessionId}/report`}
                        className="flex items-start gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"
                      >
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-semibold ${
                            answer.overall >= 70 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {answer.overall}
                        </span>
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-xs font-medium text-slate-800">{answer.questionText}</p>
                          {answer.improvement && (
                            <p className="mt-1 line-clamp-2 text-[0.7rem] text-slate-500">{answer.improvement}</p>
                          )}
                          <p className="mt-0.5 text-[0.65rem] text-slate-400">
                            {answer.sessionTitle} · {answer.category.replace("-", " ")}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="space-y-4">
              <section className="surface-card flex flex-col items-center p-5">
                <h2 className="self-start text-sm font-semibold text-slate-900">Interview readiness</h2>
                <div className="mt-3">
                  <ScoreRing score={analytics.readiness} size={150} stroke={12} caption={band.label} />
                </div>
                <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
                  Weighted from your five most recent sessions, answer coverage and round breadth.
                </p>
                <div className="mt-4 w-full space-y-3">
                  {analytics.dimensions.map((dimension) => (
                    <MetricBar key={dimension.key} label={dimension.label} value={dimension.average} />
                  ))}
                </div>
              </section>

              <section className="surface-card p-5">
                <h2 className="text-sm font-semibold text-slate-900">By round focus</h2>
                <div className="mt-3">
                  {analytics.categories.length ? (
                    <CategoryBars categories={analytics.categories} />
                  ) : (
                    <p className="text-xs text-slate-500">No category data yet.</p>
                  )}
                </div>
              </section>

              <section className="surface-card p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Icon name="bulb" className="h-4 w-4 text-amber-500" />
                  Your next 3 reps
                </h2>
                <ol className="mt-3 space-y-3">
                  {analytics.categories
                    .slice()
                    .sort((a, b) => a.average - b.average)
                    .slice(0, 3)
                    .map((entry, index) => (
                      <li key={entry.category} className="flex gap-2.5">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-900 text-[0.62rem] font-semibold text-white">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-xs font-semibold capitalize text-slate-900">
                            {entry.category.replace("-", " ")} round ({entry.average})
                          </p>
                          <p className="mt-0.5 text-[0.7rem] leading-relaxed text-slate-500">
                            {CATEGORY_ADVICE[entry.category] ?? "Keep practising consistently."}
                          </p>
                        </div>
                      </li>
                    ))}
                </ol>
                <Link
                  href={`/dashboard/interviews/new?type=${analytics.weakest[0] ?? "mixed"}`}
                  className="btn btn-secondary btn-sm mt-4 w-full"
                >
                  Practise weak round
                  <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </Link>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
