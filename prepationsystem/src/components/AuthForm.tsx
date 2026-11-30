"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import DemoLogin from "@/components/DemoLogin";
import { Icon } from "@/components/ui";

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

type Fields = { name?: string; email?: string; password?: string };

export default function AuthForm({
  mode,
  next,
  initialError,
  initialEmail,
}: {
  mode: "login" | "register";
  next?: string;
  initialError?: string;
  initialEmail?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  // True once the backend has confirmed the session and we are moving the user.
  const [opening, setOpening] = useState(false);
  const landedRef = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = useState<Fields>({});
  const [navFallback, setNavFallback] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: initialEmail ?? "",
    password: "",
    targetRole: "Software Engineer",
    experienceLevel: "Entry level",
  });

  const rawDestination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  // Never bounce back to an auth page — that would look like a failed login.
  const destination = /^\/(login|register|forgot-password|reset-password)(\?|$)/.test(rawDestination)
    ? "/dashboard"
    : rawDestination;

  // Once the dashboard route is actually mounted, refresh it so the server
  // re-renders with the authenticated session (this clears any pre-login
  // router-cache entry created when the dashboard redirected to /login).
  useEffect(() => {
    if (!opening || !pathname?.startsWith("/dashboard")) return;
    landedRef.current = true;
    setOpening(false);
    setLoading(false);
    router.refresh();
  }, [opening, pathname, router]);

  function update(key: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => ({ ...previous, [key]: undefined }));
    setError(null);
  }

  function clientValidate(): Fields {
    const errors: Fields = {};
    if (mode === "register" && form.name.trim().length < 2) errors.name = "Enter your full name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(form.email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (mode === "register") {
      if (form.password.length < 8) errors.password = "Use at least 8 characters.";
      else if (!/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
        errors.password = "Include at least one letter and one number.";
      }
    } else if (!form.password) {
      errors.password = "Enter your password.";
    }
    return errors;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const clientErrors = clientValidate();
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      setError("Please fix the highlighted fields.");
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = mode === "login" ? { email: form.email, password: form.password } : form;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: Fields;
      };
      if (!response.ok) {
        setFieldErrors(data.fields ?? {});
        throw new Error(data.error ?? "Something went wrong. Please try again.");
      }

      // The session cookie is set on this response, so it is stored before
      // fetch() resolves. Now move the user with the App Router. Client-side
      // navigation is used (instead of window.location) because it always works,
      // including when the app is embedded in a framed/sandboxed preview where
      // full-document navigation is silently ignored.
      setOpening(true);
      goToDashboard(destination);
    } catch (caught) {
      setError(
        caught instanceof TypeError
          ? "Network error — check your connection and try again."
          : caught instanceof Error
            ? caught.message
            : "Something went wrong.",
      );
      setLoading(false);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  /**
   * Navigates to the dashboard using the App Router.
   *
   * `router.replace` performs a client-side transition whose RSC request carries
   * the session cookie we just received, so the dashboard's `requireUser()` guard
   * passes and the real dashboard renders. The login entry is replaced in history
   * so Back does not return to the form.
   *
   * A single guarded fallback covers the rare case where the client router cannot
   * commit the transition: after a short wait, if the URL is still an auth page we
   * attempt a full document navigation. If that is also blocked we stop showing a
   * success claim and offer a real link instead.
   */
  function goToDashboard(target: string) {
    landedRef.current = false;
    const targetPath = target.split("?")[0] || "/dashboard";

    try {
      router.replace(target);
    } catch (error) {
      console.error("[auth] router navigation failed, falling back:", error);
      window.location.assign(target);
      return;
    }

    window.setTimeout(() => {
      if (landedRef.current) return;
      if (window.location.pathname.startsWith(targetPath)) return;
      // Router transition did not commit — try a full document navigation.
      try {
        window.location.assign(target);
      } catch {
        /* blocked: surface the manual link below */
      }
      window.setTimeout(() => {
        if (!landedRef.current) {
          setOpening(false);
          setLoading(false);
          setNavFallback(true);
        }
      }, 2500);
    }, 2000);
  }

  const inputClass = (field: keyof Fields) =>
    `input ${fieldErrors[field] ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100" : ""}`;
  const busy = loading || opening;

  return (
    <form
      onSubmit={submit}
      action={mode === "login" ? "/api/auth/login" : "/api/auth/register"}
      method="post"
      className="space-y-4"
      noValidate
      aria-busy={busy}
    >
      <input type="hidden" name="next" value={destination} />
      {mode === "register" && (
        <>
          <input type="hidden" name="targetRole" value={form.targetRole} />
          <input type="hidden" name="experienceLevel" value={form.experienceLevel} />
        </>
      )}
      {mode === "register" && (
        <div>
          <label className="field-label" htmlFor="name">
            Full name
          </label>
          <input
            id="name"
            name="name"
            className={inputClass("name")}
            placeholder="Aarav Mehta"
            value={form.name}
            onChange={(event) => update("name", event.target.value)}
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.name)}
            disabled={busy}
          />
          {fieldErrors.name && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.name}</p>}
        </div>
      )}

      <div>
        <label className="field-label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          className={inputClass("email")}
          placeholder="you@example.com"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
          autoComplete="email"
          aria-invalid={Boolean(fieldErrors.email)}
          disabled={busy}
        />
        {fieldErrors.email && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.email}</p>}
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label className="field-label" htmlFor="password">
            Password
          </label>
          {mode === "login" && (
            <Link
              href="/forgot-password"
              className="mb-1 text-[0.7rem] font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Forgot password?
            </Link>
          )}
        </div>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            className={`${inputClass("password")} pr-10`}
            placeholder={mode === "register" ? "At least 8 characters, letters + numbers" : "Your password"}
            value={form.password}
            onChange={(event) => update("password", event.target.value)}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            aria-invalid={Boolean(fieldErrors.password)}
            disabled={busy}
          />
          <button
            type="button"
            onClick={() => setShowPassword((previous) => !previous)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            <Icon name={showPassword ? "close" : "search"} className="h-3.5 w-3.5" />
          </button>
        </div>
        {fieldErrors.password && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.password}</p>}
      </div>

      {mode === "register" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="role">
              Target role
            </label>
            <select
              id="role"
              className="select"
              value={form.targetRole}
              onChange={(event) => update("targetRole", event.target.value)}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="level">
              Experience
            </label>
            <select
              id="level"
              className="select"
              value={form.experienceLevel}
              onChange={(event) => update("experienceLevel", event.target.value)}
            >
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100"
        >
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {navFallback && (
        <div
          role="status"
          className="rounded-xl bg-indigo-50 px-3 py-2.5 text-xs font-medium text-indigo-800 ring-1 ring-indigo-100"
        >
          <p>Your session is active, but this browser blocked the automatic redirect.</p>
          <p className="mt-1 text-[0.7rem] font-normal text-indigo-700">
            If the link below does not open the dashboard, your browser may be blocking cookies for embedded
            previews — open the app in its own tab and sign in there.
          </p>
          <a
            href={destination}
            target="_top"
            className="mt-1.5 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
          >
            Open my dashboard
            <Icon name="arrow-right" className="h-3 w-3" />
          </a>
        </div>
      )}

      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
            {opening
              ? "Opening your dashboard…"
              : mode === "login"
                ? "Signing in…"
                : "Creating account…"}
          </>
        ) : (
          <>
            {mode === "login" ? "Sign in" : "Create free account"}
            <Icon name="arrow-right" className="h-4 w-4" />
          </>
        )}
      </button>

      <div className="flex items-center gap-3 py-1">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[0.7rem] font-medium uppercase tracking-[0.12em] text-slate-400">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <DemoLogin label="Explore the demo workspace" redirectTo={destination} />

      <p className="pt-1 text-center text-sm text-slate-500">
        {mode === "login" ? (
          <>
            New to PrepLoop?{" "}
            <Link href="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
