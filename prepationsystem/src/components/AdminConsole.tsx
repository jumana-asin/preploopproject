"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, EmptyState, Icon, StatCard } from "@/components/ui";
import { formatDate, relativeTime, scoreBand } from "@/lib/format";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  targetRole: string;
  experienceLevel: string;
  createdAt: string;
  lastLoginAt: string | null;
  sessions: number;
  answers: number;
};

export type AdminSessionRow = {
  id: string;
  title: string;
  role: string;
  interviewType: string;
  status: string;
  overallScore: number | null;
  questionCount: number;
  createdAt: string;
  userName: string;
  userEmail: string;
};

export default function AdminConsole({
  counts,
  users: initialUsers,
  sessions,
  currentUserId,
  ai,
}: {
  counts: {
    users: number;
    admins: number;
    sessions: number;
    completed: number;
    answers: number;
    resumes: number;
    jobDescriptions: number;
    questions: number;
    avgScore: number;
  };
  users: AdminUserRow[];
  sessions: AdminSessionRow[];
  currentUserId: string;
  ai: { configured: boolean; provider: string; model: string; mode: "ai" | "local" };
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialUsers);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visible = rows.filter((row) =>
    query.trim()
      ? `${row.name} ${row.email} ${row.targetRole}`.toLowerCase().includes(query.trim().toLowerCase())
      : true,
  );

  async function patchUser(id: string, payload: Record<string, unknown>, message: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    const snapshot = rows;
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, ...(payload as Partial<AdminUserRow>) } : row)),
    );
    try {
      const response = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update that user.");
      setNotice(message);
      router.refresh();
    } catch (caught) {
      setRows(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeUser(row: AdminUserRow) {
    if (!window.confirm(`Delete ${row.name} (${row.email}) and all of their interview data?`)) return;
    const snapshot = rows;
    setBusyId(row.id);
    setError(null);
    setRows((previous) => previous.filter((entry) => entry.id !== row.id));
    try {
      const response = await fetch(`/api/admin/users/${row.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not delete that user.");
      setNotice(`${row.email} was deleted.`);
      router.refresh();
    } catch (caught) {
      setRows(snapshot);
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Users" value={counts.users} sub={`${counts.admins} admin`} icon="users" />
        <StatCard label="Sessions" value={counts.sessions} sub={`${counts.completed} completed`} icon="mic" tone="violet" />
        <StatCard label="Answers" value={counts.answers} sub={`Avg ${counts.avgScore}`} icon="brain" tone="emerald" />
        <StatCard label="Resumes" value={counts.resumes} sub={`${counts.jobDescriptions} job targets`} icon="file" tone="amber" />
        <StatCard label="Bank" value={counts.questions} sub="Saved questions" icon="library" />
      </div>

      <div
        className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs ring-1 ${
          ai.mode === "ai" ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-amber-50 text-amber-800 ring-amber-100"
        }`}
      >
        <Icon name={ai.mode === "ai" ? "check" : "alert"} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {ai.mode === "ai"
            ? `AI provider active: ${ai.provider} · ${ai.model}`
            : "No AI provider configured — question generation and scoring are running on the built-in local engine. Set OPENAI_API_KEY (or ANTHROPIC_API_KEY / GEMINI_API_KEY) to switch to real AI."}
        </span>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
          {notice}
        </div>
      )}

      <section className="surface-card overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Users</h2>
            <p className="text-xs text-slate-500">Promote admins, inspect activity or remove accounts.</p>
          </div>
          <div className="relative sm:w-64">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-8"
              placeholder="Search name, email or role"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        {visible.length === 0 ? (
          <div className="p-4">
            <EmptyState icon="users" title="No users match" description="Try a different search term." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[0.62rem] uppercase tracking-[0.08em] text-slate-400">
                  <th className="px-4 py-2 font-semibold">User</th>
                  <th className="px-3 py-2 font-semibold">Target</th>
                  <th className="px-3 py-2 font-semibold">Activity</th>
                  <th className="px-3 py-2 font-semibold">Joined</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-4 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {visible.map((row) => (
                  <tr key={row.id} className={busyId === row.id ? "opacity-50" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{row.name}</p>
                      <p className="text-[0.65rem] text-slate-400">{row.email}</p>
                      <p className="text-[0.6rem] text-slate-400">
                        Last login {row.lastLoginAt ? relativeTime(row.lastLoginAt) : "never"}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-slate-700">{row.targetRole}</p>
                      <p className="text-[0.65rem] text-slate-400">{row.experienceLevel}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {row.sessions} sessions · {row.answers} answers
                    </td>
                    <td className="px-3 py-3 text-slate-500">{formatDate(row.createdAt)}</td>
                    <td className="px-3 py-3">
                      <Badge
                        className={
                          row.role === "admin"
                            ? "bg-indigo-50 text-indigo-700 ring-indigo-100"
                            : "bg-slate-50 text-slate-500 ring-slate-200"
                        }
                      >
                        {row.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={busyId === row.id || row.id === currentUserId}
                          onClick={() =>
                            patchUser(
                              row.id,
                              { role: row.role === "admin" ? "user" : "admin" },
                              `${row.email} is now ${row.role === "admin" ? "a standard user" : "an admin"}.`,
                            )
                          }
                          className="rounded-lg px-2 py-1.5 text-[0.68rem] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                          title={row.id === currentUserId ? "You cannot change your own role" : "Toggle admin"}
                        >
                          {row.role === "admin" ? "Demote" : "Promote"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === row.id || row.id === currentUserId}
                          onClick={() => removeUser(row)}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                          aria-label="Delete user"
                        >
                          <Icon name="trash" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="surface-card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent sessions across all users</h2>
          <p className="text-xs text-slate-500">Latest {sessions.length} mock interviews.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[0.62rem] uppercase tracking-[0.08em] text-slate-400">
                <th className="px-4 py-2 font-semibold">Session</th>
                <th className="px-3 py-2 font-semibold">User</th>
                <th className="px-3 py-2 font-semibold">Round</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-4 py-2 font-semibold">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {sessions.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-800">{row.title}</p>
                    <p className="text-[0.62rem] text-slate-400">{relativeTime(row.createdAt)}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="text-slate-700">{row.userName}</p>
                    <p className="text-[0.62rem] text-slate-400">{row.userEmail}</p>
                  </td>
                  <td className="px-3 py-2.5 capitalize text-slate-500">{row.interviewType.replace("-", " ")}</td>
                  <td className="px-3 py-2.5">
                    <Badge
                      className={
                        row.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                          : "bg-amber-50 text-amber-700 ring-amber-100"
                      }
                    >
                      {row.status === "completed" ? "completed" : "in progress"}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    {typeof row.overallScore === "number" ? (
                      <span className={`font-semibold ${scoreBand(row.overallScore).tone}`}>{row.overallScore}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sessions.length === 0 && (
          <div className="p-4">
            <EmptyState icon="mic" title="No sessions yet" description="Mock interviews will appear here as users practise." />
          </div>
        )}
      </section>
    </div>
  );
}
