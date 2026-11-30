"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { formatDate, initials } from "@/lib/format";

const ROLES = [
  "Software Engineer",
  "Frontend Engineer",
  "Backend Engineer",
  "Full-stack Engineer",
  "Data Analyst",
  "Data Scientist",
  "Product Manager",
  "UI/UX Designer",
  "DevOps Engineer",
];

const LEVELS = ["Student", "Entry level", "Mid level", "Senior", "Lead"];

export default function SettingsView({
  user,
  stats,
  openAccess = false,
}: {
  user: {
    name: string;
    email: string;
    targetRole: string;
    experienceLevel: string;
    weeklyGoal: number;
    createdAt: string;
    role: string;
  };
  stats: { sessions: number; answers: number; questions: number; resumes: number };
  openAccess?: boolean;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState({
    name: user.name,
    targetRole: user.targetRole,
    experienceLevel: user.experienceLevel,
    weeklyGoal: user.weeklyGoal,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [activeSessions, setActiveSessions] = useState<
    { id: string; current: boolean; userAgent: string | null; createdAt: string; expiresAt: string }[] | null
  >(null);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/profile/sessions")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { sessions?: typeof activeSessions } | null) => {
        if (!cancelled && data?.sessions) setActiveSessions(data.sessions);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionBusy]);

  async function signOutOthers() {
    setSessionBusy(true);
    setSessionMessage(null);
    try {
      const response = await fetch("/api/profile/sessions", { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { signedOut?: number; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not sign out other devices.");
      setSessionMessage(`Signed out ${data.signedOut ?? 0} other session(s).`);
    } catch (caught) {
      setSessionMessage(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setSessionBusy(false);
    }
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not save your profile.");
      setProfileMessage({ type: "ok", text: "Profile updated — future interviews use these settings." });
      router.refresh();
    } catch (caught) {
      setProfileMessage({ type: "error", text: caught instanceof Error ? caught.message : "Something went wrong." });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage(null);
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordMessage({ type: "error", text: "The new passwords do not match." });
      return;
    }
    setSavingPassword(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update your password.");
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setPasswordMessage({ type: "ok", text: "Password updated." });
    } catch (caught) {
      setPasswordMessage({ type: "error", text: caught instanceof Error ? caught.message : "Something went wrong." });
    } finally {
      setSavingPassword(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    window.setTimeout(() => {
      if (!window.location.pathname.startsWith("/login")) {
        try {
          window.location.assign("/login");
        } catch {
          /* blocked: server-side guard redirects on the next protected request */
        }
      }
    }, 1500);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <form onSubmit={saveProfile} className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Interview profile</h2>
          <p className="mt-1 text-xs text-slate-500">
            Your target role and experience level shape the questions and difficulty the coach generates.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="name">Full name</label>
              <input
                id="name"
                className="input"
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="email">Email</label>
              <input id="email" className="input bg-slate-50 text-slate-500" value={user.email} readOnly />
            </div>
            <div>
              <label className="field-label" htmlFor="targetRole">Target role</label>
              <input
                id="targetRole"
                className="input"
                list="settings-roles"
                value={profile.targetRole}
                onChange={(event) => setProfile({ ...profile, targetRole: event.target.value })}
              />
              <datalist id="settings-roles">
                {ROLES.map((role) => (
                  <option key={role} value={role} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label" htmlFor="level">Experience level</label>
              <select
                id="level"
                className="select"
                value={profile.experienceLevel}
                onChange={(event) => setProfile({ ...profile, experienceLevel: event.target.value })}
              >
                {LEVELS.map((level) => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="goal">Weekly mock goal</label>
              <input
                id="goal"
                type="number"
                min={1}
                max={14}
                className="input"
                value={profile.weeklyGoal}
                onChange={(event) => setProfile({ ...profile, weeklyGoal: Number(event.target.value) })}
              />
            </div>
          </div>

          {profileMessage && (
            <p
              className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
                profileMessage.type === "ok"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                  : "bg-rose-50 text-rose-700 ring-rose-100"
              }`}
            >
              {profileMessage.text}
            </p>
          )}

          <button type="submit" disabled={savingProfile} className="btn btn-primary btn-sm mt-4">
            {savingProfile ? "Saving…" : "Save profile"}
          </button>
        </form>

        <form onSubmit={savePassword} className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Password</h2>
          <p className="mt-1 text-xs text-slate-500">Use at least 8 characters.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="field-label" htmlFor="current">Current password</label>
              <input
                id="current"
                type="password"
                className="input"
                value={passwords.currentPassword}
                onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="new">New password</label>
              <input
                id="new"
                type="password"
                className="input"
                value={passwords.newPassword}
                onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
                minLength={8}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="confirm">Confirm password</label>
              <input
                id="confirm"
                type="password"
                className="input"
                value={passwords.confirm}
                onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
                minLength={8}
                required
              />
            </div>
          </div>
          {passwordMessage && (
            <p
              className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ring-1 ${
                passwordMessage.type === "ok"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                  : "bg-rose-50 text-rose-700 ring-rose-100"
              }`}
            >
              {passwordMessage.text}
            </p>
          )}
          <button type="submit" disabled={savingPassword} className="btn btn-secondary btn-sm mt-4">
            {savingPassword ? "Updating…" : "Update password"}
          </button>
        </form>

        {openAccess && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              <Icon name="alert" className="h-3.5 w-3.5" />
              Open access mode is on
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900/80">
              The login page is disabled and every visitor uses this workspace. To bring sign-in back, set{" "}
              <code className="rounded bg-white/70 px-1 py-0.5 text-[0.7rem]">REQUIRE_LOGIN=true</code> and restart the
              server.
            </p>
          </section>
        )}

        {!openAccess && (
        <section className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Sessions & devices</h2>
          <p className="mt-1 text-xs text-slate-500">
            Signing out clears this device only. Your sessions, feedback and readiness history are saved.
          </p>

          <div className="mt-3 space-y-1.5">
            {activeSessions === null ? (
              <div className="space-y-2">
                <div className="skeleton h-9 w-full" />
                <div className="skeleton h-9 w-full" />
              </div>
            ) : (
              activeSessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.72rem] font-medium text-slate-700">
                      {session.userAgent?.slice(0, 60) || "Unknown device"}
                    </p>
                    <p className="text-[0.65rem] text-slate-400">
                      Started {formatDate(session.createdAt)} · expires {formatDate(session.expiresAt)}
                    </p>
                  </div>
                  {session.current ? (
                    <span className="chip bg-emerald-50 text-emerald-700 ring-emerald-100">this device</span>
                  ) : (
                    <span className="chip bg-slate-50 text-slate-500 ring-slate-200">active</span>
                  )}
                </div>
              ))
            )}
          </div>

          {sessionMessage && (
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 ring-1 ring-slate-100">
              {sessionMessage}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={signOut} disabled={signingOut} className="btn btn-secondary btn-sm">
              <Icon name="logout" className="h-3.5 w-3.5" />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
            <button type="button" onClick={signOutOthers} disabled={sessionBusy} className="btn btn-ghost btn-sm">
              {sessionBusy ? "Signing out…" : "Sign out other devices"}
            </button>
          </div>
        </section>
        )}
      </div>

      <aside className="space-y-4">
        <div className="surface-card p-5 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-lg font-semibold text-white shadow-lg shadow-indigo-500/25">
            {initials(user.name)}
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">{user.name}</p>
          <p className="text-xs text-slate-500">{user.email}</p>
          <span
            className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide ring-1 ${
              user.role === "admin"
                ? "bg-indigo-50 text-indigo-700 ring-indigo-100"
                : "bg-slate-50 text-slate-500 ring-slate-200"
            }`}
          >
            <Icon name={user.role === "admin" ? "shield" : "users"} className="h-2.5 w-2.5" />
            {user.role}
          </span>
          <p className="mt-1 text-[0.68rem] text-slate-400">Member since {formatDate(user.createdAt)}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-left">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Sessions</p>
              <p className="text-lg font-semibold text-slate-900">{stats.sessions}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Answers</p>
              <p className="text-lg font-semibold text-slate-900">{stats.answers}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Questions</p>
              <p className="text-lg font-semibold text-slate-900">{stats.questions}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-slate-400">Resumes</p>
              <p className="text-lg font-semibold text-slate-900">{stats.resumes}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
            <Icon name="shield" className="h-3.5 w-3.5" />
            Your data stays yours
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-indigo-900/80">
            Resumes, answers and evaluations are stored against your account only. You can delete any session,
            resume or question at any time — deletions are permanent.
          </p>
        </div>
      </aside>
    </div>
  );
}
