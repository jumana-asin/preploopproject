"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { SessionSummary } from "@/lib/queries";
import { Badge, EmptyState, Icon } from "@/components/ui";
import { label, relativeTime, scoreBand } from "@/lib/format";

type Filter = "all" | "in_progress" | "completed";

export default function SessionsView({ sessions }: { sessions: SessionSummary[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function rename(session: SessionSummary) {
    const next = window.prompt("Rename this session", titles[session.id] ?? session.title);
    if (!next || next.trim().length < 3) return;
    const trimmed = next.trim().slice(0, 120);
    const previous = titles[session.id];
    setTitles((current) => ({ ...current, [session.id]: trimmed }));
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (!response.ok) throw new Error("Could not rename this session.");
      router.refresh();
    } catch (caught) {
      setTitles((current) => {
        const nextTitles = { ...current };
        if (previous) nextTitles[session.id] = previous;
        else delete nextTitles[session.id];
        return nextTitles;
      });
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    }
  }

  const visible = useMemo(
    () =>
      sessions
        .filter((session) => !removed.includes(session.id))
        .filter((session) => (filter === "all" ? true : session.status === filter))
        .filter((session) =>
          search.trim()
            ? `${session.title} ${session.role} ${session.interviewType}`.toLowerCase().includes(search.trim().toLowerCase())
            : true,
        ),
    [sessions, removed, filter, search],
  );

  async function remove(id: string) {
    if (!window.confirm("Delete this mock interview and all of its feedback? This cannot be undone.")) return;
    setBusy(id);
    setError(null);
    setRemoved((previous) => [...previous, id]);
    try {
      const response = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete this session.");
      router.refresh();
    } catch (caught) {
      setRemoved((previous) => previous.filter((entry) => entry !== id));
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const counts = {
    all: sessions.filter((session) => !removed.includes(session.id)).length,
    in_progress: sessions.filter((session) => !removed.includes(session.id) && session.status !== "completed").length,
    completed: sessions.filter((session) => !removed.includes(session.id) && session.status === "completed").length,
  };

  return (
    <div className="space-y-4">
      <div className="surface-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "all", label: "All sessions" },
              { key: "in_progress", label: "In progress" },
              { key: "completed", label: "Completed" },
            ] as { key: Filter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === tab.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
              <span className={`ml-1.5 ${filter === tab.key ? "text-slate-300" : "text-slate-400"}`}>
                {counts[tab.key]}
              </span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-8"
            placeholder="Search sessions"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-100">{error}</div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon="mic"
          title={sessions.length === 0 ? "No mock interviews yet" : "Nothing matches that filter"}
          description={
            sessions.length === 0
              ? "Set up your first AI mock interview. You pick the role, round type and difficulty — the coach generates the questions and scores every answer."
              : "Try a different tab or clear your search to see your sessions."
          }
          action={
            sessions.length === 0 ? (
              <Link href="/dashboard/interviews/new" className="btn btn-primary btn-sm">
                <Icon name="plus" className="h-3.5 w-3.5" />
                New mock interview
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setFilter("all");
                  setSearch("");
                }}
              >
                Reset filters
              </button>
            )
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map((session) => {
            const isDone = session.status === "completed";
            const progress = Math.round((session.answered / Math.max(1, session.questionCount)) * 100);
            return (
              <li
                key={session.id}
                className={`surface-card group relative p-4 transition ${busy === session.id ? "opacity-60" : "hover:-translate-y-0.5 hover:shadow-lg"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className="bg-slate-100 text-slate-600 ring-slate-200">{label(session.interviewType)}</Badge>
                      <Badge className="bg-slate-50 text-slate-500 ring-slate-200">{session.difficulty}</Badge>
                      {!isDone && <Badge className="bg-amber-50 text-amber-700 ring-amber-100">In progress</Badge>}
                    </div>
                    <Link
                      href={`/dashboard/interviews/${session.id}`}
                      className="mt-2 block truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {titles[session.id] ?? session.title}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {session.role} · {relativeTime(session.completedAt ?? session.createdAt)}
                    </p>
                  </div>
                  {isDone && typeof session.overallScore === "number" ? (
                    <div className="text-right">
                      <p className={`text-xl font-semibold ${scoreBand(session.overallScore).tone}`}>{session.overallScore}</p>
                      <p className="text-[0.62rem] uppercase tracking-[0.08em] text-slate-400">score</p>
                    </div>
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-600">
                      <Icon name="play" className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[0.68rem] text-slate-500">
                    <span>
                      {session.answered}/{session.questionCount} questions answered
                    </span>
                    <span>{progress}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${isDone ? "bg-gradient-to-r from-indigo-500 to-violet-500" : "bg-amber-400"}`}
                      style={{ width: `${Math.max(3, progress)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <Link href={`/dashboard/interviews/${session.id}`} className="btn btn-secondary btn-sm">
                    {isDone ? "View report" : "Continue"}
                    <Icon name="arrow-right" className="h-3.5 w-3.5" />
                  </Link>
                  <div className="flex items-center gap-1">
                    {isDone && (
                      <Link href={`/dashboard/interviews/${session.id}/report`} className="btn btn-ghost btn-sm">
                        Feedback
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => rename(session)}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Rename session"
                      title="Rename session"
                    >
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(session.id)}
                      disabled={busy === session.id}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      aria-label="Delete session"
                      title="Delete session"
                    >
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
