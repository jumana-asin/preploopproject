"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icon } from "@/components/ui";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render error:", error.message, error.digest ?? "");
  }, [error]);

  return (
    <div className="surface-card mx-auto max-w-md p-7 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
        <Icon name="alert" className="h-5 w-5" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-slate-950">Something went wrong on this page</h1>
      <p className="mt-1.5 text-sm text-slate-500">
        Your data is safe. Try loading the page again — if it keeps failing, head back to the dashboard.
      </p>
      {error.digest && <p className="mt-2 text-[0.65rem] text-slate-400">Reference: {error.digest}</p>}
      <div className="mt-5 flex items-center justify-center gap-2">
        <button type="button" onClick={reset} className="btn btn-primary btn-sm">
          Try again
        </button>
        <Link href="/dashboard" className="btn btn-secondary btn-sm">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
