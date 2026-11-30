"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui";

export default function DemoLogin({
  label = "Try the live demo",
  className = "btn btn-secondary w-full",
  redirectTo = "/dashboard",
}: {
  label?: string;
  className?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startDemo() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Could not start the demo.");
      }
      // Client-side navigation via the App Router: the cookie from the response is
      // already stored, so the dashboard guard passes. This also works when the
      // app is framed and full-document navigation is blocked.
      router.replace(redirectTo);
      router.refresh();
      window.setTimeout(() => {
        if (!window.location.pathname.startsWith(redirectTo.split("?")[0] || "/dashboard")) {
          window.location.assign(redirectTo);
        }
      }, 2000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={startDemo} disabled={loading} className={className}>
        {loading ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            Loading demo…
          </>
        ) : (
          <>
            <Icon name="play" className="h-3.5 w-3.5" />
            {label}
          </>
        )}
      </button>
      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
