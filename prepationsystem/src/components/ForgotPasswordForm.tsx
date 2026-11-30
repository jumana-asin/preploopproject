"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    resetUrl?: string;
    expiresInMinutes?: number;
    devNote?: string;
  } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) {
      setFieldError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fields?: { email?: string };
        message?: string;
        resetUrl?: string;
        expiresInMinutes?: number;
        devNote?: string;
      };
      if (!response.ok) {
        setFieldError(data.fields?.email ?? null);
        throw new Error(data.error ?? "Could not start the reset.");
      }
      setResult({
        message: data.message ?? "Check your email for a reset link.",
        resetUrl: data.resetUrl,
        expiresInMinutes: data.expiresInMinutes,
        devNote: data.devNote,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-3 text-xs font-medium text-emerald-800 ring-1 ring-emerald-100">
          <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{result.message}</span>
        </div>

        {result.resetUrl ? (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-indigo-700">
              Continue the reset
            </p>
            {result.devNote && <p className="mt-1 text-[0.72rem] leading-relaxed text-indigo-900/80">{result.devNote}</p>}
            <Link href={result.resetUrl.replace(/^https?:\/\/[^/]+/, "")} className="btn btn-primary btn-sm mt-2.5 w-full">
              Choose a new password
              <Icon name="arrow-right" className="h-3.5 w-3.5" />
            </Link>
            <p className="mt-2 break-all text-[0.65rem] text-indigo-900/60">{result.resetUrl}</p>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-slate-500">
            The link expires in {result.expiresInMinutes ?? 30} minutes and can only be used once.
          </p>
        )}

        <Link href="/login" className="btn btn-secondary w-full">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label className="field-label" htmlFor="email">
          Email address
        </label>
        <input
          id="email"
          type="email"
          className={`input ${fieldError ? "border-rose-300" : ""}`}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setFieldError(null);
            setError(null);
          }}
          autoComplete="email"
        />
        {fieldError && <p className="mt-1 text-[0.7rem] font-medium text-rose-600">{fieldError}</p>}
      </div>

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
            Creating reset link…
          </>
        ) : (
          <>
            Send reset link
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
