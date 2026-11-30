"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui";

export default function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string; token?: string }>({});
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const errors: typeof fieldErrors = {};
    if (form.password.length < 8) errors.password = "Use at least 8 characters.";
    else if (!/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      errors.password = "Include at least one letter and one number.";
    }
    if (form.password !== form.confirmPassword) errors.confirmPassword = "Passwords do not match.";
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...form }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: typeof fieldErrors;
      };
      if (!response.ok) {
        setFieldErrors(data.fields ?? {});
        throw new Error(data.error ?? "Could not reset your password.");
      }
      setDone(true);
      setTimeout(() => router.replace("/login"), 2200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-3 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>This reset link is missing its token. Request a new link to continue.</span>
        </div>
        <Link href="/forgot-password" className="btn btn-primary w-full">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-3 text-xs font-medium text-emerald-800 ring-1 ring-emerald-100">
          <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Password updated. All other sessions were signed out. Redirecting you to sign in…</span>
        </div>
        <Link href="/login" className="btn btn-primary w-full">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label className="field-label" htmlFor="new-password">
          New password
        </label>
        <input
          id="new-password"
          type="password"
          className={`input ${fieldErrors.password ? "border-rose-300" : ""}`}
          placeholder="At least 8 characters, letters + numbers"
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
          autoComplete="new-password"
        />
        {fieldErrors.password && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.password}</p>}
      </div>

      <div>
        <label className="field-label" htmlFor="confirm-password">
          Confirm new password
        </label>
        <input
          id="confirm-password"
          type="password"
          className={`input ${fieldErrors.confirmPassword ? "border-rose-300" : ""}`}
          placeholder="Repeat your new password"
          value={form.confirmPassword}
          onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })}
          autoComplete="new-password"
        />
        {fieldErrors.confirmPassword && (
          <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldErrors.confirmPassword}</p>
        )}
      </div>

      {fieldErrors.token && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
          {fieldErrors.token}
        </p>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button type="submit" disabled={loading} className="btn btn-primary w-full">
        {loading ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
            Updating password…
          </>
        ) : (
          <>
            Set new password
            <Icon name="arrow-right" className="h-4 w-4" />
          </>
        )}
      </button>

      <Link href="/login" className="btn btn-ghost w-full">
        Back to sign in
      </Link>
    </form>
  );
}
