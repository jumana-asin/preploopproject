"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge, EmptyState, Icon, MetricBar } from "@/components/ui";
import { formatShortDate } from "@/lib/format";

export type ResumeAnalysisDto = {
  summary: string;
  strengths: string[];
  gaps: string[];
  suggestedQuestions: string[];
  skills: string[];
  yearsOfExperience: number | null;
  atsScore: number | null;
};

export type ResumeItem = {
  id: string;
  title: string;
  targetRole: string;
  content: string;
  skills: string[];
  analysis: ResumeAnalysisDto | null;
  provider: string;
  fileName: string | null;
  fileSize: number | null;
  isPrimary: boolean;
  updatedAt: string;
  usageCount: number;
};

type FormState = {
  title: string;
  targetRole: string;
  content: string;
  skills: string;
  isPrimary: boolean;
};

export default function ResumeManager({
  initialResumes,
  targetRole,
}: {
  initialResumes: ResumeItem[];
  targetRole: string;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [resumes, setResumes] = useState(initialResumes);
  const [form, setForm] = useState<FormState>({ title: "", targetRole, content: "", skills: "", isPrimary: false });
  const [file, setFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(initialResumes[0]?.id ?? null);

  function openCreate() {
    setEditingId(null);
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
    setForm({ title: "", targetRole, content: "", skills: "", isPrimary: resumes.length === 0 });
    setShowForm(true);
    setError(null);
  }

  function openEdit(resume: ResumeItem) {
    setEditingId(resume.id);
    setFile(null);
    setForm({
      title: resume.title,
      targetRole: resume.targetRole,
      content: resume.content,
      skills: resume.skills.join(", "),
      isPrimary: resume.isPrimary,
    });
    setShowForm(true);
    setError(null);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!editingId && !file && form.content.trim().length < 40) {
      setError("Attach a text resume (.txt, .md) or paste at least 40 characters of resume content.");
      return;
    }

    setSaving(true);
    try {
      let response: Response;
      if (file) {
        const body = new FormData();
        body.append("file", file);
        body.append("title", form.title);
        body.append("targetRole", form.targetRole);
        body.append("skills", form.skills);
        body.append("isPrimary", String(form.isPrimary));
        if (form.content.trim()) body.append("content", form.content);
        response = await fetch(editingId ? `/api/resumes/${editingId}` : "/api/resumes", {
          method: editingId ? "PATCH" : "POST",
          body,
        });
      } else {
        response = await fetch(editingId ? `/api/resumes/${editingId}` : "/api/resumes", {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        resume?: ResumeItem;
        provider?: string;
      };
      if (!response.ok || !data.resume) throw new Error(data.error ?? "Could not save this resume.");

      const saved: ResumeItem = {
        ...data.resume,
        skills: data.resume.skills ?? [],
        analysis: data.resume.analysis ?? null,
        usageCount: 0,
      };
      setResumes((previous) => {
        const next = editingId
          ? previous.map((resume) => (resume.id === saved.id ? { ...resume, ...saved, usageCount: resume.usageCount } : resume))
          : [saved, ...previous];
        return form.isPrimary ? next.map((resume) => ({ ...resume, isPrimary: resume.id === saved.id })) : next;
      });
      setExpanded(saved.id);
      setShowForm(false);
      setEditingId(null);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setNotice(
        editingId
          ? "Resume updated and re-analysed."
          : `Resume analysed with ${data.provider === "local" ? "the local analyser" : `AI (${data.provider})`}.`,
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function reanalyze(resume: ResumeItem) {
    setBusyId(resume.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/resumes/${resume.id}/analyze`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        resume?: ResumeItem;
        provider?: string;
      };
      if (!response.ok || !data.resume) throw new Error(data.error ?? "Could not analyse that resume.");
      setResumes((previous) =>
        previous.map((item) =>
          item.id === resume.id
            ? { ...item, analysis: data.resume!.analysis, skills: data.resume!.skills, provider: data.resume!.provider }
            : item,
        ),
      );
      setExpanded(resume.id);
      setNotice(`Re-analysed with ${data.provider === "local" ? "the local analyser" : `AI (${data.provider})`}.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(resume: ResumeItem) {
    if (!window.confirm(`Delete "${resume.title}"? Sessions linked to it stay, but lose the resume link.`)) return;
    const snapshot = resumes;
    setBusyId(resume.id);
    setResumes((previous) => previous.filter((item) => item.id !== resume.id));
    try {
      const response = await fetch(`/api/resumes/${resume.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete that resume.");
      router.refresh();
    } catch (caught) {
      setResumes(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  async function makePrimary(resume: ResumeItem) {
    const snapshot = resumes;
    setResumes((previous) => previous.map((item) => ({ ...item, isPrimary: item.id === resume.id })));
    try {
      const response = await fetch(`/api/resumes/${resume.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPrimary: true }),
      });
      if (!response.ok) throw new Error("Could not update the primary resume.");
    } catch (caught) {
      setResumes(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    }
  }

  async function generateQuestions(resume: ResumeItem) {
    setGeneratingId(resume.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/resumes/${resume.id}/questions`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string; items?: unknown[] };
      if (!response.ok) throw new Error(data.error ?? "Could not generate questions.");
      setNotice(`${data.items?.length ?? 0} resume-based questions added to your question bank.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setGeneratingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {resumes.length} resume{resumes.length === 1 ? "" : "s"} · analysed to power resume-based questions
        </p>
        <button type="button" onClick={openCreate} className="btn btn-primary btn-sm">
          <Icon name="plus" className="h-3.5 w-3.5" />
          Add resume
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
        <form onSubmit={save} className="surface-card animate-rise space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{editingId ? "Edit resume" : "Add a resume"}</h2>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost btn-sm">
              <Icon name="close" className="h-3.5 w-3.5" />
              Close
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="resume-title">Title</label>
              <input
                id="resume-title"
                className="input"
                placeholder="Frontend Engineer — 2026"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="resume-role">Target role</label>
              <input
                id="resume-role"
                className="input"
                value={form.targetRole}
                onChange={(event) => setForm({ ...form, targetRole: event.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="resume-file">Upload a text file (optional)</label>
            <input
              id="resume-file"
              ref={fileInput}
              type="file"
              accept=".txt,.md,.markdown,.json,.rtf,.csv,text/plain,text/markdown"
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                setFile(selected);
                if (selected && !form.title) {
                  setForm((previous) => ({ ...form, title: selected.name.replace(/\.[^.]+$/, "") }));
                }
              }}
              className="block w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
            />
            <p className="mt-1 text-[0.68rem] text-slate-400">
              Plain-text formats only (.txt, .md, .json, .rtf, .csv, max 2 MB). For PDF or DOCX, copy the text and
              paste it below.
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="resume-content">
              Or paste resume text {editingId && <span className="font-normal normal-case tracking-normal text-slate-400">(editing re-analyses)</span>}
            </label>
            <textarea
              id="resume-content"
              className="textarea min-h-[170px] font-mono text-[0.78rem]"
              placeholder="Paste your resume text here — experience bullets, projects, skills, education."
              value={form.content}
              onChange={(event) => setForm({ ...form, content: event.target.value })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label className="field-label" htmlFor="resume-skills">Extra skills (comma separated)</label>
              <input
                id="resume-skills"
                className="input"
                placeholder="React, GraphQL, leadership"
                value={form.skills}
                onChange={(event) => setForm({ ...form, skills: event.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                checked={form.isPrimary}
                onChange={(event) => setForm({ ...form, isPrimary: event.target.checked })}
              />
              Primary resume
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
              {saving ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                  Analysing…
                </>
              ) : editingId ? (
                "Save & re-analyse"
              ) : (
                "Upload & analyse"
              )}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost btn-sm">Cancel</button>
          </div>
        </form>
      )}

      {resumes.length === 0 ? (
        <EmptyState
          icon="file"
          title="No resume uploaded yet"
          description="Add your resume so PrepLoop can ask about your actual projects, metrics and skills — the questions interviewers really use."
          action={
            <button type="button" onClick={openCreate} className="btn btn-primary btn-sm">
              <Icon name="plus" className="h-3.5 w-3.5" />
              Add your first resume
            </button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {resumes.map((resume) => (
            <li key={resume.id} className={`surface-card p-4 ${busyId === resume.id ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {resume.isPrimary && (
                      <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-100">
                        <Icon name="check" className="h-2.5 w-2.5" />
                        Primary
                      </Badge>
                    )}
                    <Badge className="bg-slate-50 text-slate-500 ring-slate-200">{resume.targetRole}</Badge>
                    <Badge className="bg-slate-50 text-slate-400 ring-slate-200">
                      {resume.provider === "local" ? "local analyser" : resume.provider}
                    </Badge>
                  </div>
                  <h3 className="mt-1.5 truncate text-sm font-semibold text-slate-900">{resume.title}</h3>
                  <p className="text-[0.7rem] text-slate-400">
                    Updated {formatShortDate(resume.updatedAt)} · {resume.usageCount} session
                    {resume.usageCount === 1 ? "" : "s"}
                    {resume.fileName ? ` · ${resume.fileName}` : ""}
                  </p>
                </div>
                {typeof resume.analysis?.atsScore === "number" && (
                  <div className="text-right">
                    <p className="text-xl font-semibold text-slate-900">{resume.analysis.atsScore}</p>
                    <p className="text-[0.6rem] uppercase tracking-[0.08em] text-slate-400">ats score</p>
                  </div>
                )}
              </div>

              {resume.analysis ? (
                <div className="mt-3 space-y-2.5">
                  <p className="text-xs leading-relaxed text-slate-600">{resume.analysis.summary}</p>
                  <MetricBar
                    label="Resume strength"
                    value={resume.analysis.atsScore ?? 0}
                    hint={
                      resume.analysis.yearsOfExperience
                        ? `${resume.analysis.yearsOfExperience} years of experience detected`
                        : undefined
                    }
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-100">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-emerald-700">Strengths</p>
                      <ul className="mt-1 space-y-1">
                        {resume.analysis.strengths.slice(0, 3).map((item) => (
                          <li key={item} className="text-xs leading-relaxed text-emerald-900">• {item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-100">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-amber-700">Gaps</p>
                      <ul className="mt-1 space-y-1">
                        {resume.analysis.gaps.slice(0, 3).map((item) => (
                          <li key={item} className="text-xs leading-relaxed text-amber-900">• {item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-[0.7rem] text-slate-400">
                  This resume has not been analysed yet — run an analysis to unlock feedback.
                </p>
              )}

              {resume.skills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {resume.skills.slice(0, 10).map((skill) => (
                    <span key={skill} className="chip bg-slate-50 text-slate-600 ring-slate-200">{skill}</span>
                  ))}
                  {resume.skills.length > 10 && (
                    <span className="chip bg-slate-50 text-slate-400 ring-slate-200">+{resume.skills.length - 10}</span>
                  )}
                </div>
              )}

              {resume.analysis && resume.analysis.suggestedQuestions.length > 0 && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setExpanded(expanded === resume.id ? null : resume.id)}
                    className="flex items-center gap-1 text-[0.7rem] font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <Icon name="sparkles" className="h-3 w-3" />
                    {expanded === resume.id ? "Hide" : "Show"} suggested resume questions
                  </button>
                  {expanded === resume.id && (
                    <ul className="mt-2 space-y-1.5 rounded-xl bg-indigo-50/50 p-3 ring-1 ring-indigo-100">
                      {resume.analysis.suggestedQuestions.slice(0, 4).map((question) => (
                        <li key={question} className="text-[0.72rem] leading-relaxed text-indigo-950">
                          • {question}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => generateQuestions(resume)}
                  disabled={generatingId === resume.id}
                  className="btn btn-primary btn-sm"
                >
                  {generatingId === resume.id ? (
                    <>
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Icon name="sparkles" className="h-3.5 w-3.5" />
                      Generate questions
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => reanalyze(resume)}
                  disabled={busyId === resume.id}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="brain" className="h-3.5 w-3.5" />
                  Re-analyse
                </button>
                <Link href={`/dashboard/interviews/new?resume=${resume.id}`} className="btn btn-secondary btn-sm">
                  <Icon name="play" className="h-3 w-3" />
                  Interview
                </Link>
                <div className="ml-auto flex items-center gap-1">
                  {!resume.isPrimary && (
                    <button
                      type="button"
                      onClick={() => makePrimary(resume)}
                      className="rounded-lg px-2 py-1.5 text-[0.68rem] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    >
                      Set primary
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(resume)}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Edit resume"
                  >
                    <Icon name="pencil" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(resume)}
                    disabled={busyId === resume.id}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    aria-label="Delete resume"
                  >
                    <Icon name="trash" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
          <Icon name="shield" className="h-3.5 w-3.5" />
          How resume analysis works
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-indigo-900/80">
          We extract skills, measure how quantified your impact is, and score the resume for clarity. Analysis and
          generated questions can probe any claim you make — be ready to defend every number.
        </p>
      </div>
    </div>
  );
}
