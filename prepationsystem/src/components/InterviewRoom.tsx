"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Badge, Icon, MetricBar, ScoreRing } from "@/components/ui";
import { CATEGORY_STYLES, DIFFICULTY_STYLES, label, scoreBand } from "@/lib/format";

export type EvaluationDto = {
  overall: number;
  relevance: number;
  clarity: number;
  depth: number;
  structure: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  modelAnswer: string;
  keywordsHit: string[];
  keywordsMissing: string[];
};

export type FollowUpDto = {
  id: string;
  question: string;
  answer: string | null;
  score: number | null;
  summary: string | null;
  strengths: string[];
  improvements: string[];
};

export type RoomQuestion = {
  id: string;
  position: number;
  text: string;
  category: string;
  difficulty: string;
  userAnswer: string | null;
  answerSeconds: number | null;
  evaluation: EvaluationDto | null;
  followUp: FollowUpDto | null;
};

export type RoomSession = {
  id: string;
  title: string;
  role: string;
  interviewType: string;
  difficulty: string;
  status: string;
  questionCount: number;
  overallScore: number | null;
  provider: string;
};

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export default function InterviewRoom({
  session,
  questions: initialQuestions,
}: {
  session: RoomSession;
  questions: RoomQuestion[];
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState<RoomQuestion[]>(initialQuestions);
  const [activeId, setActiveId] = useState<string>(() => {
    const firstUnanswered = initialQuestions.find((question) => !question.evaluation);
    return (firstUnanswered ?? initialQuestions[0])?.id ?? "";
  });
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialQuestions.map((question) => [question.id, question.userAnswer ?? ""])),
  );
  const [editing, setEditing] = useState<string[]>([]);
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const active = questions.find((question) => question.id === activeId) ?? questions[0];
  const answeredCount = questions.filter((question) => question.evaluation).length;
  const isEditing = editing.includes(active?.id ?? "");
  const draft = drafts[active?.id ?? ""] ?? "";
  const evaluation = active?.evaluation ?? null;
  const showForm = !evaluation || isEditing;

  useEffect(() => {
    setElapsed(0);
    setError(null);
  }, [activeId]);

  useEffect(() => {
    if (!showForm) return;
    const timer = window.setInterval(() => setElapsed((previous) => previous + 1), 1000);
    return () => window.clearInterval(timer);
  }, [showForm, activeId]);

  const firstUnansweredIndex = useMemo(() => questions.findIndex((question) => !question.evaluation), [questions]);

  function updateDraft(value: string) {
    if (!active) return;
    setDrafts((previous) => ({ ...previous, [active.id]: value }));
  }

  async function submitAnswer() {
    if (!active) return;
    const answer = draft.trim();
    if (answer.length < 8) {
      setError("Write at least a full sentence before asking the coach to score it.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: active.id, answer, answerSeconds: elapsed }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        evaluation?: EvaluationDto;
        followUp?: FollowUpDto;
        question?: { userAnswer?: string; answerSeconds?: number };
        fields?: { answer?: string };
      };
      if (!response.ok || !data.evaluation) throw new Error(data.error ?? "The coach could not score that answer.");
      const nextEvaluation = data.evaluation;
      setQuestions((previous) =>
        previous.map((question) =>
          question.id === active.id
            ? {
                ...question,
                userAnswer: data.question?.userAnswer ?? answer,
                answerSeconds: data.question?.answerSeconds ?? elapsed,
                evaluation: nextEvaluation,
                followUp: data.followUp ?? null,
              }
            : question,
        ),
      );
      setFollowUpDrafts((previous) => ({ ...previous, [active.id]: "" }));
      setDrafts((previous) => ({ ...previous, [active.id]: data.question?.userAnswer ?? answer }));
      setEditing((previous) => previous.filter((id) => id !== active.id));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitFollowUp() {
    if (!active?.followUp) return;
    const answer = (followUpDrafts[active.id] ?? "").trim();
    if (answer.length < 8) {
      setError("Add at least a sentence to your follow-up answer.");
      return;
    }
    setFollowUpBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}/follow-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followUpId: active.followUp.id, answer }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        followUp?: FollowUpDto;
        evaluation?: { overall: number; summary: string; strengths: string[]; improvements: string[] };
      };
      if (!response.ok || !data.followUp) throw new Error(data.error ?? "Could not score that follow-up.");
      const saved = data.followUp;
      const evaluation = data.evaluation;
      setQuestions((previous) =>
        previous.map((question) =>
          question.id === active.id
            ? {
                ...question,
                followUp: {
                  ...saved,
                  summary: evaluation?.summary ?? saved.summary,
                  strengths: evaluation?.strengths ?? saved.strengths,
                  improvements: evaluation?.improvements ?? saved.improvements,
                  score: evaluation?.overall ?? saved.score,
                },
              }
            : question,
        ),
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setFollowUpBusy(false);
    }
  }

  function goToNext() {
    const currentIndex = questions.findIndex((question) => question.id === active.id);
    const next = questions[currentIndex + 1] ?? questions.find((question) => !question.evaluation);
    if (next) {
      setActiveId(next.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function finish() {
    if (!answeredCount) {
      setError("Answer at least one question before finishing.");
      return;
    }
    if (!window.confirm(`Finish the interview with ${answeredCount} of ${questions.length} answered?`)) return;
    setFinishing(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}/complete`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not finish the interview.");
      router.push(`/dashboard/interviews/${session.id}/report`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setFinishing(false);
    }
  }

  if (!active) {
    return (
      <div className="surface-card p-8 text-center">
        <p className="text-sm font-medium text-slate-700">This session has no questions.</p>
        <Link href="/dashboard/interviews" className="btn btn-secondary btn-sm mt-3">Back to sessions</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href="/dashboard/interviews"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-slate-800"
          >
            <Icon name="arrow-right" className="h-3 w-3 rotate-180" />
            All sessions
          </Link>
          <h1 className="mt-1.5 truncate text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{session.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge className="bg-slate-100 text-slate-600 ring-slate-200">{session.role}</Badge>
            <Badge className={CATEGORY_STYLES[session.interviewType] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
              {label(session.interviewType)}
            </Badge>
            <Badge className={DIFFICULTY_STYLES[session.difficulty] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
              {session.difficulty}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 sm:flex">
            <Icon name="clock" className="h-3.5 w-3.5 text-slate-400" />
            {formatClock(elapsed)}
          </div>
          <button type="button" onClick={finish} disabled={finishing || !answeredCount} className="btn btn-secondary">
            {finishing ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
                Finishing…
              </>
            ) : (
              <>
                <Icon name="check" className="h-4 w-4" />
                Finish & get report
              </>
            )}
          </button>
        </div>
      </header>

      <div className="surface-card flex items-center gap-3 px-4 py-3">
        <div className="flex-1">
          <div className="flex items-center justify-between text-[0.7rem] font-medium text-slate-500">
            <span>
              Question {questions.findIndex((question) => question.id === active.id) + 1} of {questions.length}
            </span>
            <span>{answeredCount} answered</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 transition-all duration-500"
              style={{ width: `${Math.max(3, (answeredCount / questions.length) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          <section className="surface-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge className={CATEGORY_STYLES[active.category] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
                {label(active.category)}
              </Badge>
              <Badge className={DIFFICULTY_STYLES[active.difficulty] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
                {active.difficulty}
              </Badge>
              {evaluation && (
                <span className="ml-auto flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />
                  Scored
                </span>
              )}
            </div>
            <h2 className="mt-3 text-base font-semibold leading-snug text-slate-900 sm:text-lg">{active.text}</h2>

            {showForm ? (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="answer" className="field-label mb-0">
                    Your answer
                  </label>
                  <span className="text-[0.68rem] text-slate-400">{draft.trim().split(/\s+/).filter(Boolean).length} words</span>
                </div>
                <textarea
                  id="answer"
                  className="textarea min-h-[190px]"
                  placeholder="Talk it through the way you would out loud: the context, what you did, the trade-off and the result…"
                  value={draft}
                  onChange={(event) => updateDraft(event.target.value)}
                  maxLength={8000}
                  disabled={submitting}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[0.7rem] text-slate-400">
                    <Icon name="clock" className="h-3 w-3" />
                    {formatClock(elapsed)} on this question
                  </p>
                  <div className="flex items-center gap-2">
                    {isEditing && evaluation && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing((previous) => previous.filter((id) => id !== active.id));
                          setDrafts((previous) => ({ ...previous, [active.id]: active.userAnswer ?? "" }));
                        }}
                        className="btn btn-ghost btn-sm"
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                    )}
                    <button type="button" onClick={submitAnswer} disabled={submitting} className="btn btn-primary btn-sm">
                      {submitting ? (
                        <>
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                          Coach is scoring…
                        </>
                      ) : (
                        <>
                          <Icon name="sparkles" className="h-3.5 w-3.5" />
                          Submit for AI feedback
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Your answer</p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{active.userAnswer}</p>
                  <div className="mt-2 flex items-center gap-3 text-[0.68rem] text-slate-400">
                    <span>{draft.trim().split(/\s+/).filter(Boolean).length} words</span>
                    {active.answerSeconds ? <span>{formatClock(active.answerSeconds)} thinking aloud</span> : null}
                    <button
                      type="button"
                      onClick={() => setEditing((previous) => [...previous, active.id])}
                      className="ml-auto inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <Icon name="pencil" className="h-3 w-3" />
                      Revise answer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {submitting && (
            <section className="surface-card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
                AI coach is evaluating your answer
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Checking relevance, clarity, depth and structure against what interviewers listen for.
              </p>
              <div className="mt-4 space-y-2.5">
                <div className="skeleton h-3 w-3/4" />
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-5/6" />
                <div className="skeleton h-16 w-full" />
              </div>
            </section>
          )}

          {evaluation && !submitting && (
            <section className="surface-card overflow-hidden animate-rise">
              <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
                <ScoreRing score={evaluation.overall} size={104} stroke={9} caption={scoreBand(evaluation.overall).label} />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-indigo-600">AI coach feedback</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{evaluation.summary}</p>
                </div>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="space-y-3">
                  <MetricBar label="Relevance" value={evaluation.relevance} />
                  <MetricBar label="Clarity" value={evaluation.clarity} />
                  <MetricBar label="Depth" value={evaluation.depth} />
                  <MetricBar label="Structure" value={evaluation.structure} />
                </div>
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-100">
                    <p className="flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                      <Icon name="check" className="h-3 w-3" /> What worked
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {evaluation.strengths.map((strength) => (
                        <li key={strength} className="flex gap-1.5 text-xs leading-relaxed text-emerald-900">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                          {strength}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-100">
                    <p className="flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-amber-700">
                      <Icon name="bulb" className="h-3 w-3" /> Fix next time
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {evaluation.improvements.map((improvement) => (
                        <li key={improvement} className="flex gap-1.5 text-xs leading-relaxed text-amber-900">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                          {improvement}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {(evaluation.keywordsHit.length > 0 || evaluation.keywordsMissing.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-5 py-3">
                  <span className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Core ideas</span>
                  {evaluation.keywordsHit.map((word) => (
                    <span key={word} className="chip bg-emerald-50 text-emerald-700 ring-emerald-100">
                      <Icon name="check" className="h-2.5 w-2.5" />
                      {word}
                    </span>
                  ))}
                  {evaluation.keywordsMissing.map((word) => (
                    <span key={word} className="chip bg-slate-50 text-slate-500 ring-slate-200">
                      {word}
                    </span>
                  ))}
                </div>
              )}

              <details className="report border-t border-slate-100 px-5 py-3">
                <summary className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Icon name="bulb" className="h-3.5 w-3.5 text-indigo-500" />
                    Model answer outline
                  </span>
                  <Icon name="chevron-down" className="chevron h-4 w-4 text-slate-400" />
                </summary>
                <p className="mt-2 whitespace-pre-wrap rounded-xl bg-indigo-50/60 p-3 text-xs leading-relaxed text-indigo-950 ring-1 ring-indigo-100">
                  {evaluation.modelAnswer}
                </p>
              </details>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
                <span className="text-[0.7rem] text-slate-400">
                  Question {questions.findIndex((question) => question.id === active.id) + 1} of {questions.length} scored
                </span>
                {firstUnansweredIndex === -1 || questions.findIndex((question) => question.id === active.id) < questions.length - 1 ? (
                  <button type="button" onClick={goToNext} className="btn btn-primary btn-sm">
                    Next question
                    <Icon name="arrow-right" className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button type="button" onClick={finish} disabled={finishing} className="btn btn-primary btn-sm">
                    <Icon name="check" className="h-3.5 w-3.5" />
                    Finish & see report
                  </button>
                )}
              </div>
            </section>
          )}

          {evaluation && !submitting && active.followUp && (
            <section className="surface-card overflow-hidden border-l-2 border-l-violet-400">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
                <Badge className="bg-violet-50 text-violet-700 ring-violet-200">
                  <Icon name="sparkles" className="h-2.5 w-2.5" />
                  AI follow-up
                </Badge>
                <span className="text-[0.7rem] text-slate-500">
                  Generated from your answer — this is what a real interviewer asks next.
                </span>
                {typeof active.followUp.score === "number" && (
                  <span className={`ml-auto text-xs font-semibold ${scoreBand(active.followUp.score).tone}`}>
                    {active.followUp.score}/100
                  </span>
                )}
              </div>
              <div className="p-5">
                <p className="text-sm font-medium leading-snug text-slate-900">{active.followUp.question}</p>

                {!active.followUp.answer ? (
                  <div className="mt-3">
                    <textarea
                      className="textarea min-h-[110px]"
                      placeholder="Answer the follow-up the way you would in the room…"
                      value={followUpDrafts[active.id] ?? ""}
                      onChange={(event) =>
                        setFollowUpDrafts((previous) => ({ ...previous, [active.id]: event.target.value }))
                      }
                      disabled={followUpBusy}
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <p className="text-[0.68rem] text-slate-400">Optional but strongly recommended.</p>
                      <button
                        type="button"
                        onClick={submitFollowUp}
                        disabled={followUpBusy}
                        className="btn btn-secondary btn-sm"
                      >
                        {followUpBusy ? (
                          <>
                            <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
                            Scoring…
                          </>
                        ) : (
                          <>
                            <Icon name="sparkles" className="h-3.5 w-3.5" />
                            Submit follow-up
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Your follow-up answer
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {active.followUp.answer}
                      </p>
                    </div>
                    {active.followUp.summary && (
                      <p className="text-xs leading-relaxed text-slate-600">{active.followUp.summary}</p>
                    )}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-100">
                        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                          Worked
                        </p>
                        <ul className="mt-1 space-y-1">
                          {active.followUp.strengths.slice(0, 3).map((item) => (
                            <li key={item} className="text-xs leading-relaxed text-emerald-900">• {item}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-100">
                        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-amber-700">
                          Improve
                        </p>
                        <ul className="mt-1 space-y-1">
                          {active.followUp.improvements.slice(0, 3).map((item) => (
                            <li key={item} className="text-xs leading-relaxed text-amber-900">• {item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          <div className="surface-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">Questions</h2>
              <span className="text-[0.68rem] font-semibold text-slate-400">{answeredCount}/{questions.length}</span>
            </div>
            <ol className="mt-2.5 space-y-1">
              {questions.map((question, index) => {
                const isActive = question.id === active.id;
                const done = Boolean(question.evaluation);
                return (
                  <li key={question.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(question.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={`flex w-full items-start gap-2 rounded-xl px-2 py-2 text-left transition ${
                        isActive ? "bg-slate-900 text-white" : "hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.62rem] font-semibold ${
                          done
                            ? "bg-emerald-100 text-emerald-700"
                            : isActive
                              ? "bg-white/15 text-white"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {done ? <Icon name="check" className="h-3 w-3" /> : index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[0.72rem] font-medium ${isActive ? "text-white" : "text-slate-700"}`}>
                          {question.text}
                        </span>
                        <span className={`block text-[0.62rem] ${isActive ? "text-slate-300" : "text-slate-400"}`}>
                          {label(question.category)}
                          {question.evaluation ? ` · ${question.evaluation.overall}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5">
            <p className="flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-indigo-700">
              <Icon name="bulb" className="h-3 w-3" /> Answer recipe
            </p>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-indigo-900">
              Context in one line → what you personally did → the trade-off you weighed → the measurable result.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
