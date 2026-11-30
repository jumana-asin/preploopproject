"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, EmptyState, Icon } from "@/components/ui";
import { CATEGORIES, CATEGORY_STYLES, DIFFICULTIES, DIFFICULTY_STYLES, label } from "@/lib/format";

export type BankItem = {
  id: string;
  text: string;
  category: string;
  difficulty: string;
  role: string;
  tags: string[];
  expectedPoints: string[];
  source: string;
  notes: string | null;
  isSaved: boolean;
};

const SOURCE_LABELS: Record<string, string> = {
  ai: "AI generated",
  resume: "From resume",
  manual: "Added by you",
};

type FormState = {
  text: string;
  category: string;
  difficulty: string;
  role: string;
  tags: string;
  notes: string;
  expectedPoints: string;
};

const emptyForm = (role: string): FormState => ({
  text: "",
  category: "technical",
  difficulty: "medium",
  role,
  tags: "",
  notes: "",
  expectedPoints: "",
});

export default function QuestionBankView({
  initialItems,
  targetRole,
}: {
  initialItems: BankItem[];
  targetRole: string;
}) {
  const [items, setItems] = useState<BankItem[]>(initialItems);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showManual, setShowManual] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm(targetRole));
  const [creating, setCreating] = useState(false);

  const [showGenerate, setShowGenerate] = useState(false);
  const [genCategory, setGenCategory] = useState("technical");
  const [genCount, setGenCount] = useState(3);
  const [generating, setGenerating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(emptyForm(targetRole));
  const [savingEdit, setSavingEdit] = useState(false);

  const visible = useMemo(
    () =>
      items
        .filter((item) => (categoryFilter === "all" ? true : item.category === categoryFilter))
        .filter((item) => (savedOnly ? item.isSaved : true))
        .filter((item) =>
          search.trim()
            ? `${item.text} ${item.tags.join(" ")} ${item.role}`.toLowerCase().includes(search.trim().toLowerCase())
            : true,
        ),
    [items, categoryFilter, savedOnly, search],
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const item of items) map[item.category] = (map[item.category] ?? 0) + 1;
    return map;
  }, [items]);

  async function generate() {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "generate", category: genCategory, count: genCount, role: targetRole }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; items?: BankItem[] };
      if (!response.ok || !data.items) throw new Error(data.error ?? "Could not generate questions.");
      setItems((previous) => [...data.items!, ...previous]);
      setNotice(`${data.items.length} new questions generated for ${targetRole}.`);
      setShowGenerate(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setGenerating(false);
    }
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const response = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; items?: BankItem[] };
      if (!response.ok || !data.items) throw new Error(data.error ?? "Could not save that question.");
      setItems((previous) => [...data.items!, ...previous]);
      setForm(emptyForm(targetRole));
      setShowManual(false);
      setNotice("Question added to your bank.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleSaved(item: BankItem) {
    setItems((previous) => previous.map((entry) => (entry.id === item.id ? { ...entry, isSaved: !entry.isSaved } : entry)));
    try {
      const response = await fetch(`/api/questions/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSaved: !item.isSaved }),
      });
      if (!response.ok) throw new Error("Could not update that question.");
    } catch (caught) {
      setItems((previous) => previous.map((entry) => (entry.id === item.id ? { ...entry, isSaved: item.isSaved } : entry)));
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this question from your bank?")) return;
    const snapshot = items;
    setBusyId(id);
    setItems((previous) => previous.filter((item) => item.id !== id));
    try {
      const response = await fetch(`/api/questions/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete that question.");
    } catch (caught) {
      setItems(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(item: BankItem) {
    setEditingId(item.id);
    setEditForm({
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      role: item.role,
      tags: item.tags.join(", "),
      notes: item.notes ?? "",
      expectedPoints: item.expectedPoints.join("\n"),
    });
  }

  async function saveEdit(id: string) {
    setSavingEdit(true);
    setError(null);
    const snapshot = items;
    const optimistic: BankItem = {
      ...items.find((item) => item.id === id)!,
      text: editForm.text,
      category: editForm.category,
      difficulty: editForm.difficulty,
      tags: editForm.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      notes: editForm.notes || null,
    };
    setItems((previous) => previous.map((item) => (item.id === id ? optimistic : item)));
    try {
      const response = await fetch(`/api/questions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!response.ok) throw new Error("Could not save your changes.");
      setEditingId(null);
      setNotice("Question updated.");
    } catch (caught) {
      setItems(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {["technical", "behavioral", "hr", "system-design"].map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === category ? "all" : category)}
            className={`surface-card p-3 text-left transition hover:-translate-y-0.5 ${
              categoryFilter === category ? "ring-2 ring-indigo-200" : ""
            }`}
          >
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-slate-400">{label(category)}</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">{counts[category] ?? 0}</p>
          </button>
        ))}
      </div>

      <div className="surface-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-8"
            placeholder="Search questions, tags or role"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select className="select w-auto" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="all">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {label(category)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSavedOnly((previous) => !previous)}
            className={`btn btn-sm ${savedOnly ? "btn-primary" : "btn-secondary"}`}
          >
            <Icon name={savedOnly ? "check" : "library"} className="h-3.5 w-3.5" />
            Saved
          </button>
          <button type="button" onClick={() => setShowManual((previous) => !previous)} className="btn btn-secondary btn-sm">
            <Icon name="plus" className="h-3.5 w-3.5" />
            Add
          </button>
          <button type="button" onClick={() => setShowGenerate((previous) => !previous)} className="btn btn-primary btn-sm">
            <Icon name="sparkles" className="h-3.5 w-3.5" />
            Generate
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">{error}</div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
          <span className="flex items-center gap-1.5">
            <Icon name="check" className="h-3.5 w-3.5" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showGenerate && (
        <section className="surface-card animate-rise p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
              <Icon name="sparkles" className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Generate personalised questions</h2>
              <p className="text-xs text-slate-500">Built for {targetRole}, ready to rehearse or save.</p>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_auto] sm:items-end">
            <div>
              <span className="field-label">Category</span>
              <select className="select" value={genCategory} onChange={(event) => setGenCategory(event.target.value)}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {label(category)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="field-label">How many</span>
              <select className="select" value={genCount} onChange={(event) => setGenCount(Number(event.target.value))}>
                {[1, 2, 3, 5].map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" onClick={generate} disabled={generating} className="btn btn-primary">
              {generating ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                  Generating…
                </>
              ) : (
                <>
                  <Icon name="sparkles" className="h-4 w-4" />
                  Generate
                </>
              )}
            </button>
          </div>
          {generating && (
            <div className="mt-3 space-y-2">
              <div className="skeleton h-3 w-2/3" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          )}
        </section>
      )}

      {showManual && (
        <form onSubmit={create} className="surface-card animate-rise space-y-3 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Add your own question</h2>
          <div>
            <label className="field-label" htmlFor="new-text">Question</label>
            <textarea
              id="new-text"
              className="textarea min-h-[80px]"
              placeholder="e.g. Tell me about a time you had to push back on a deadline."
              value={form.text}
              onChange={(event) => setForm({ ...form, text: event.target.value })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <span className="field-label">Category</span>
              <select className="select" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>{label(category)}</option>
                ))}
              </select>
            </div>
            <div>
              <span className="field-label">Difficulty</span>
              <select className="select" value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}>
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>{difficulty}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="new-role">Role</label>
              <input id="new-role" className="input" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="new-tags">Tags (comma separated)</label>
              <input id="new-tags" className="input" placeholder="React, performance" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} />
            </div>
            <div>
              <label className="field-label" htmlFor="new-notes">Notes</label>
              <input id="new-notes" className="input" placeholder="What to remember when answering" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="new-points">What a strong answer covers (one per line)</label>
            <textarea
              id="new-points"
              className="textarea min-h-[70px]"
              placeholder={"the situation\nwhat you did\nthe measurable result"}
              value={form.expectedPoints}
              onChange={(event) => setForm({ ...form, expectedPoints: event.target.value })}
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={creating} className="btn btn-primary btn-sm">
              {creating ? "Saving…" : "Save question"}
            </button>
            <button type="button" onClick={() => setShowManual(false)} className="btn btn-ghost btn-sm">Cancel</button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon="library"
          title={items.length === 0 ? "Your question bank is empty" : "No questions match those filters"}
          description={
            items.length === 0
              ? "Generate role-specific questions with the AI coach, pull them from a resume, or add your own. Everything stays searchable."
              : "Clear the search or switch categories to see the rest of your bank."
          }
          action={
            <button type="button" onClick={() => setShowGenerate(true)} className="btn btn-primary btn-sm">
              <Icon name="sparkles" className="h-3.5 w-3.5" />
              Generate questions
            </button>
          }
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {visible.map((item) => (
            <li key={item.id} className="surface-card p-4">
              {editingId === item.id ? (
                <div className="space-y-2.5">
                  <textarea
                    className="textarea min-h-[80px]"
                    value={editForm.text}
                    onChange={(event) => setEditForm({ ...editForm, text: event.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select className="select" value={editForm.category} onChange={(event) => setEditForm({ ...editForm, category: event.target.value })}>
                      {CATEGORIES.map((category) => (
                        <option key={category} value={category}>{label(category)}</option>
                      ))}
                    </select>
                    <select className="select" value={editForm.difficulty} onChange={(event) => setEditForm({ ...editForm, difficulty: event.target.value })}>
                      {DIFFICULTIES.map((difficulty) => (
                        <option key={difficulty} value={difficulty}>{difficulty}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    className="input"
                    placeholder="Tags, comma separated"
                    value={editForm.tags}
                    onChange={(event) => setEditForm({ ...editForm, tags: event.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="Notes"
                    value={editForm.notes}
                    onChange={(event) => setEditForm({ ...editForm, notes: event.target.value })}
                  />
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => saveEdit(item.id)} disabled={savingEdit} className="btn btn-primary btn-sm">
                      {savingEdit ? "Saving…" : "Save changes"}
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="btn btn-ghost btn-sm">Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className={CATEGORY_STYLES[item.category] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
                      {label(item.category)}
                    </Badge>
                    <Badge className={DIFFICULTY_STYLES[item.difficulty] ?? "bg-slate-100 text-slate-600 ring-slate-200"}>
                      {item.difficulty}
                    </Badge>
                    <span className="text-[0.65rem] font-medium uppercase tracking-[0.06em] text-slate-400">
                      {SOURCE_LABELS[item.source] ?? item.source}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSaved(item)}
                      className={`ml-auto rounded-lg p-1.5 transition ${
                        item.isSaved ? "text-amber-500 hover:bg-amber-50" : "text-slate-300 hover:bg-slate-100 hover:text-slate-500"
                      }`}
                      aria-label={item.isSaved ? "Remove from saved" : "Save question"}
                      title={item.isSaved ? "Saved" : "Save question"}
                    >
                      <Icon name="book" className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-2 text-sm font-medium leading-snug text-slate-900">{item.text}</p>
                  {item.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.map((tag) => (
                        <span key={tag} className="chip bg-slate-50 text-slate-500 ring-slate-200">#{tag}</span>
                      ))}
                    </div>
                  )}
                  {item.notes && <p className="mt-2 text-xs leading-relaxed text-slate-500">{item.notes}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <Link
                      href={`/dashboard/interviews/new?type=${item.category}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <Icon name="play" className="h-3 w-3" />
                      Practise this round
                    </Link>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Edit question"
                      >
                        <Icon name="pencil" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(item.id)}
                        disabled={busyId === item.id}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        aria-label="Delete question"
                      >
                        <Icon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
