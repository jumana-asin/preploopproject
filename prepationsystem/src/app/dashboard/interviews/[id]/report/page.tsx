import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, CategoryBars, EmptyState, Icon, MetricBar, ScoreRing, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { CATEGORY_STYLES, DIFFICULTY_STYLES, average, formatDate, label, scoreBand } from "@/lib/format";
import { getSessionDetail } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const detail = await getSessionDetail(user.id, id);
  if (!detail) notFound();

  const { session, questions } = detail;
  const scored = questions.filter((question) => question.evaluation);
  const evaluations = scored.map((question) => question.evaluation!);
  const overall = session.overallScore ?? average(evaluations.map((evaluation) => evaluation.overall));
  const band = scoreBand(overall);
  const dimensions = [
    { label: "Relevance", value: average(evaluations.map((evaluation) => evaluation.relevance)) },
    { label: "Clarity", value: average(evaluations.map((evaluation) => evaluation.clarity)) },
    { label: "Depth", value: average(evaluations.map((evaluation) => evaluation.depth)) },
    { label: "Structure", value: average(evaluations.map((evaluation) => evaluation.structure)) },
  ];
  const weakestDimension = [...dimensions].sort((a, b) => a.value - b.value)[0];

  const categoryMap = new Map<string, number[]>();
  for (const question of scored) {
    const list = categoryMap.get(question.category) ?? [];
    list.push(question.evaluation!.overall);
    categoryMap.set(question.category, list);
  }
  const categories = Array.from(categoryMap.entries()).map(([category, scores]) => ({
    category,
    average: average(scores),
    count: scores.length,
  }));

  const improvementFrequency = new Map<string, number>();
  for (const evaluation of evaluations) {
    for (const item of evaluation.improvements ?? []) {
      improvementFrequency.set(item, (improvementFrequency.get(item) ?? 0) + 1);
    }
  }
  const topImprovements = Array.from(improvementFrequency.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([text, count]) => ({ text, count }));
  const topStrengths = Array.from(
    new Set(evaluations.flatMap((evaluation) => evaluation.strengths ?? [])),
  ).slice(0, 4);

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <Link
            href="/dashboard/interviews"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-slate-800"
          >
            <Icon name="arrow-right" className="h-3 w-3 rotate-180" />
            All sessions
          </Link>
          <h1 className="mt-1.5 truncate text-2xl font-semibold tracking-tight text-slate-950">{session.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <Badge className="bg-slate-100 text-slate-600 ring-slate-200">{session.role}</Badge>
            <Badge className={CATEGORY_STYLES[session.interviewType] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
              {label(session.interviewType)}
            </Badge>
            <Badge className={DIFFICULTY_STYLES[session.difficulty] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
              {session.difficulty}
            </Badge>
            <span>· {formatDate(session.completedAt ?? session.createdAt)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/dashboard/interviews" className="btn btn-secondary btn-sm">
            All sessions
          </Link>
          <Link href={`/dashboard/interviews/new?type=${session.interviewType}`} className="btn btn-primary btn-sm">
            <Icon name="play" className="h-3.5 w-3.5" />
            Practise again
          </Link>
        </div>
      </header>

      {session.status !== "completed" && (
        <div className="flex flex-col items-start justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-100 sm:flex-row sm:items-center">
          <p className="text-xs font-medium text-amber-800">
            This session is still in progress — {scored.length} of {questions.length} questions have feedback.
          </p>
          <Link href={`/dashboard/interviews/${session.id}`} className="btn btn-secondary btn-sm">
            Continue session
          </Link>
        </div>
      )}

      {scored.length === 0 ? (
        <EmptyState
          icon="target"
          title="No scored answers yet"
          description="Answer at least one question and the AI coach will build a full feedback report."
          action={
            <Link href={`/dashboard/interviews/${session.id}`} className="btn btn-primary btn-sm">
              Open the interview
            </Link>
          }
        />
      ) : (
        <>
          <section className="surface-card overflow-hidden">
            <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:p-6">
              <div className="flex flex-col items-center justify-center gap-1">
                <ScoreRing score={overall} size={148} stroke={12} caption={band.label} />
                <p className="text-[0.68rem] font-medium uppercase tracking-[0.08em] text-slate-400">Overall score</p>
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  {band.label} performance across {scored.length} scored question{scored.length === 1 ? "" : "s"}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {overall >= 80
                    ? "You are answering at the level a hiring panel expects. Keep the structure and start practising under time pressure."
                    : overall >= 65
                      ? `Solid foundation. Your fastest win is ${weakestDimension.label.toLowerCase()} — focus your next two sessions there.`
                      : "The fundamentals are visible but the delivery needs tightening. Prioritise the fixes below, then run this round again."}
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {dimensions.map((dimension) => (
                    <MetricBar key={dimension.label} label={dimension.label} value={dimension.value} />
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {session.focusAreas.map((area) => (
                    <span key={area} className="chip bg-slate-100 text-slate-600 ring-slate-200">
                      {area}
                    </span>
                  ))}
                  <span className="chip bg-indigo-50 text-indigo-700 ring-indigo-100">
                    <Icon name="target" className="h-2.5 w-2.5" />
                    Readiness snapshot {session.readinessScore ?? overall}%
                  </span>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard label="Questions" value={`${scored.length}/${questions.length}`} sub="Answered" icon="library" />
            <StatCard
              label="Best answer"
              value={Math.max(...evaluations.map((evaluation) => evaluation.overall))}
              sub={label(scored.reduce((best, question) => (question.evaluation!.overall > best.evaluation!.overall ? question : best)).category)}
              icon="target"
              tone="emerald"
            />
            <StatCard
              label="Needs work"
              value={Math.min(...evaluations.map((evaluation) => evaluation.overall))}
              sub={label(scored.reduce((worst, question) => (question.evaluation!.overall < worst.evaluation!.overall ? question : worst)).category)}
              icon="alert"
              tone="amber"
            />
            <StatCard label="Coach focus" value={weakestDimension.label} sub={`${weakestDimension.value} average`} icon="brain" tone="violet" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="surface-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Icon name="layers" className="h-4 w-4 text-indigo-500" />
                Performance by round focus
              </h2>
              <div className="mt-4">
                {categories.length ? (
                  <CategoryBars categories={categories} />
                ) : (
                  <p className="text-xs text-slate-500">Not enough data yet.</p>
                )}
              </div>
            </section>
            <section className="surface-card p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Icon name="bulb" className="h-4 w-4 text-amber-500" />
                Priority fixes
              </h2>
              <ul className="mt-3 space-y-2">
                {topImprovements.map((item) => (
                  <li key={item.text} className="flex gap-2 rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-100">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-100 text-[0.6rem] font-semibold text-amber-700">
                      {item.count}
                    </span>
                    <p className="text-xs leading-relaxed text-amber-900">{item.text}</p>
                  </li>
                ))}
              </ul>
              {topStrengths.length > 0 && (
                <div className="mt-4">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Keep doing this</p>
                  <ul className="mt-1.5 space-y-1">
                    {topStrengths.map((strength) => (
                      <li key={strength} className="flex gap-1.5 text-xs leading-relaxed text-slate-600">
                        <Icon name="check" className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                        {strength}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Question-by-question breakdown</h2>
            {questions.map((question, index) => (
              <details key={question.id} className="report surface-card overflow-hidden" open={index === 0}>
                <summary className="flex items-start gap-3 p-4">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-[0.7rem] font-semibold text-slate-600">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug text-slate-900">{question.text}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge className={CATEGORY_STYLES[question.category] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
                        {label(question.category)}
                      </Badge>
                      {question.evaluation ? (
                        <span className={`text-xs font-semibold ${scoreBand(question.evaluation.overall).tone}`}>
                          {question.evaluation.overall}/100
                        </span>
                      ) : (
                        <Badge className="bg-slate-50 text-slate-500 ring-slate-200">Not answered</Badge>
                      )}
                    </div>
                  </div>
                  <Icon name="chevron-down" className="chevron mt-1 h-4 w-4 shrink-0 text-slate-400" />
                </summary>
                <div className="space-y-3 border-t border-slate-100 p-4">
                  {question.userAnswer ? (
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Your answer</p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{question.userAnswer}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">You skipped this question.</p>
                  )}
                  {question.evaluation && (
                    <>
                      <p className="text-sm leading-relaxed text-slate-700">{question.evaluation.summary}</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-100">
                          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-emerald-700">Worked</p>
                          <ul className="mt-1.5 space-y-1">
                            {(question.evaluation.strengths ?? []).map((item) => (
                              <li key={item} className="text-xs leading-relaxed text-emerald-900">• {item}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-100">
                          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-amber-700">Improve</p>
                          <ul className="mt-1.5 space-y-1">
                            {(question.evaluation.improvements ?? []).map((item) => (
                              <li key={item} className="text-xs leading-relaxed text-amber-900">• {item}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      <details className="report rounded-xl bg-indigo-50/60 p-3 ring-1 ring-indigo-100">
                        <summary className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                          Model answer outline
                          <Icon name="chevron-down" className="chevron h-3.5 w-3.5 text-indigo-400" />
                        </summary>
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-indigo-950">
                          {question.evaluation.modelAnswer}
                        </p>
                      </details>
                      {question.followUp && (
                        <div className="rounded-xl border-l-2 border-l-violet-400 bg-violet-50/50 p-3 ring-1 ring-violet-100">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="chip bg-violet-100 text-violet-700 ring-violet-200">
                              <Icon name="sparkles" className="h-2.5 w-2.5" />
                              AI follow-up
                            </span>
                            {typeof question.followUp.score === "number" && (
                              <span className={`text-xs font-semibold ${scoreBand(question.followUp.score).tone}`}>
                                {question.followUp.score}/100
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs font-medium leading-relaxed text-violet-950">
                            {question.followUp.question}
                          </p>
                          {question.followUp.answer ? (
                            <>
                              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-white/70 p-2 text-xs leading-relaxed text-slate-700">
                                {question.followUp.answer}
                              </p>
                              {question.followUp.summary && (
                                <p className="mt-1.5 text-[0.7rem] leading-relaxed text-violet-900/80">
                                  {question.followUp.summary}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="mt-1 text-[0.7rem] text-violet-900/60">You did not answer this follow-up.</p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
