"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, EmptyState, Icon, MetricBar } from "@/components/ui";
import { formatDate } from "@/lib/format";

export type JobTarget = {
  id: string;
  title: string;
  company: string | null;
  role: string;
  content: string;
  provider: string;
  createdAt: string;
  analysis: {
    summary: string;
    seniority: string;
    mustHaveSkills: string[];
    niceToHaveSkills: string[];
    responsibilities: string[];
    interviewThemes: string[];
    matchScore: number | null;
    missingSkills: string[];
    talkingPoints: string[];
  } | null;
};

type FormState = { title: string; company: string; role: string; content: string };

export default function JobTargetsView({
  initialItems,
  defaultRole,
}: {
  initialItems: JobTarget[];
  defaultRole: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [form, setForm] = useState<FormState>({ title: "", company: "", role: defaultRole, content: "" });
  const [showForm, setShowForm] = useState(initialItems.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; content?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);

  function reset() {
    setForm({ title: "", company: "", role: defaultRole, content: "" });
    setEditingId(null);
    setFieldErrors({});
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const errors: typeof fieldErrors = {};
    if (form.title.trim().length < 2) errors.title = "Give this target a title.";
    if (form.content.trim().length < 60) errors.content = "Paste the full job description (60+ characters).";
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(editingId ? `/api/job-descriptions/${editingId}` : "/api/job-descriptions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json().catch(() => ({}))) as {
        item?: JobTarget;
        error?: string;
        fields?: typeof fieldErrors;
        provider?: string;
      };
      if (!response.ok || !data.item) {
        setFieldErrors(data.fields ?? {});
        throw new Error(data.error ?? "Could not analyse that job description.");
      }
      setItems((previous) =>
        editingId ? previous.map((item) => (item.id === data.item!.id ? data.item! : item)) : [data.item!, ...previous],
      );
      setNotice(
        `Analysed with ${data.provider === "local" ? "the local rubric engine" : `AI (${data.provider})`} — ${
          data.item.analysis?.mustHaveSkills.length ?? 0
        } skills extracted.`,
      );
      setShowForm(false);
      reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  function edit(item: JobTarget) {
    setEditingId(item.id);
    setForm({ title: item.title, company: item.company ?? "", role: item.role, content: item.content });
    setShowForm(true);
    setError(null);
  }

  async function remove(item: JobTarget) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    const snapshot = items;
    setBusyId(item.id);
    setItems((previous) => previous.filter((entry) => entry.id !== item.id));
    try {
      const response = await fetch(`/api/job-descriptions/${item.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete that target.");
      router.refresh();
    } catch (caught) {
      setItems(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  async function generateQuestions(item: JobTarget) {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/job-descriptions/${item.id}/questions`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string; items?: unknown[] };
      if (!response.ok) throw new Error(data.error ?? "Could not generate questions.");
      setNotice(`${data.items?.length ?? 0} questions for "${item.title}" were added to your question bank.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {items.length} job target{items.length === 1 ? "" : "s"} · analysed against your primary resume
        </p>
        <button
          type="button"
          onClick={() => {
            if (showForm) setShowForm(false);
            else {
              reset();
              setShowForm(true);
            }
          }}
          className="btn btn-primary btn-sm"
        >
          <Icon name={showForm ? "close" : "plus"} className="h-3.5 w-3.5" />
          {showForm ? "Close" : "Add job target"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">{error}</div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
          <span className="flex items-center gap-1.5">
            <Icon name="check" className="h-3.5 w-3.5" />
            {notice}
            <Link href="/dashboard/questions" className="font-semibold underline underline-offset-2">
              View bank
            </Link>
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={save} className="surface-card animate-rise space-y-3 p-4" noValidate>
          <h2 className="text-sm font-semibold text-slate-900">
            {editingId ? "Edit job target" : "Analyse a job description"}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="field-label" htmlFor="jd-title">Job title</label>
              <input
                id="jd-title"
                className={`input ${fieldErrors.title ? "border-rose-300" : ""}`}
                placeholder="Senior Frontend Engineer"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
              {fieldErrors.title && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.title}</p>}
            </div>
            <div>
              <label className="field-label" htmlFor="jd-company">Company</label>
              <input
                id="jd-company"
                className="input"
                placeholder="Nimbus Labs"
                value={form.company}
                onChange={(event) => setForm({ ...form, company: event.target.value })}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="jd-role">Role category</label>
              <input
                id="jd-role"
                className="input"
                value={form.role}
                onChange={(event) => setForm({ ...form, role: event.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="jd-content">Job description</label>
            <textarea
              id="jd-content"
              className={`textarea min-h-[150px] ${fieldErrors.content ? "border-rose-300" : ""}`}
              placeholder="Paste the responsibilities, requirements and nice-to-haves from the posting…"
              value={form.content}
              onChange={(event) => setForm({ ...form, content: event.target.value })}
            />
            {fieldErrors.content && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.content}</p>}
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
              {saving ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                  Analysing…
                </>
              ) : (
                <>
                  <Icon name="sparkles" className="h-3.5 w-3.5" />
                  {editingId ? "Re-analyse & save" : "Analyse job description"}
                </>
              )}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  reset();
                  setShowForm(false);
                }}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon="target"
          title="No job targets yet"
          description="Paste a job description and PrepLoop will extract the required skills, estimate your match, flag gaps and generate interview questions for that exact role."
          action={
            <button type="button" onClick={() => setShowForm(true)} className="btn btn-primary btn-sm">
              <Icon name="plus" className="h-3.5 w-3.5" />
              Add your first target
            </button>
          }
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className={`surface-card p-4 ${busyId === item.id ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-100">
                      {item.analysis?.seniority ?? "role"}
                    </Badge>
                    <Badge className="bg-slate-50 text-slate-500 ring-slate-200">
                      {item.provider === "local" ? "local engine" : item.provider}
                    </Badge>
                  </div>
                  <h3 className="mt-1.5 truncate text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="text-[0.7rem] text-slate-400">
                    {item.company ? `${item.company} · ` : ""}Added {formatDate(item.createdAt)}
                  </p>
                </div>
                {typeof item.analysis?.matchScore === "number" && (
                  <div className="text-right">
                    <p className="text-xl font-semibold text-slate-900">{item.analysis.matchScore}%</p>
                    <p className="text-[0.6rem] uppercase tracking-[0.08em] text-slate-400">match</p>
                  </div>
                )}
              </div>

              {item.analysis && (
                <div className="mt-2.5 space-y-2.5">
                  <p className="text-xs leading-relaxed text-slate-600">{item.analysis.summary}</p>
                  <MetricBar label="Match against your resume" value={item.analysis.matchScore ?? 0} />

                  {item.analysis.mustHaveSkills.length > 0 && (
                    <div>
                      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Must have</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.analysis.mustHaveSkills.slice(0, 12).map((skill) => (
                          <span key={skill} className="chip bg-slate-50 text-slate-600 ring-slate-200">{skill}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.analysis.missingSkills.length > 0 && (
                    <div>
                      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-rose-500">Gaps to close</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.analysis.missingSkills.slice(0, 8).map((skill) => (
                          <span key={skill} className="chip bg-rose-50 text-rose-700 ring-rose-100">{skill}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.analysis.interviewThemes.length > 0 && (
                    <div>
                      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">
                        They will probe
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {item.analysis.interviewThemes.slice(0, 4).map((theme) => (
                          <li key={theme} className="flex gap-1.5 text-[0.7rem] leading-relaxed text-slate-600">
                            <Icon name="chevron-right" className="mt-0.5 h-2.5 w-2.5 shrink-0 text-indigo-400" />
                            {theme}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => generateQuestions(item)}
                  disabled={busyId === item.id}
                  className="btn btn-primary btn-sm"
                >
                  <Icon name="sparkles" className="h-3.5 w-3.5" />
                  Questions
                </button>
                <Link href={`/dashboard/interviews/new?job=${item.id}`} className="btn btn-secondary btn-sm">
                  <Icon name="play" className="h-3 w-3" />
                  Practise this role
                </Link>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => edit(item)}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Edit job target"
                  >
                    <Icon name="pencil" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(item)}
                    disabled={busyId === item.id}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    aria-label="Delete job target"
                  >
                    <Icon name="trash" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
