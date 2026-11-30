import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import AuthShell from "@/components/AuthShell";
import { Icon } from "@/components/ui";
import { ensureSeed } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/validate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · PrepLoop",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; email?: string }>;
}) {
  await ensureSeed();
  const user = await getCurrentUser();
  const params = await searchParams;
  const next = safeNext(params.next, "/dashboard");
  if (user) redirect(next);
  const sessionExpired = params.error === "session-expired";
  const formError = params.error && !sessionExpired ? params.error : undefined;

  return (
    <AuthShell
      title="Welcome back"
      subtitle={
        params.error === "session-expired"
          ? "Your session expired. Sign in again to pick up where you left off."
          : next !== "/dashboard"
            ? "Sign in to continue — we'll take you straight back to the page you were on."
            : "Sign in to continue your interview practice."
      }
    >
      {sessionExpired && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900 ring-1 ring-amber-200"
        >
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            <span className="block font-semibold">Your session is no longer valid.</span>
            <span className="mt-0.5 block font-normal leading-relaxed text-amber-800">
              It expired or was signed out elsewhere. Sign in again to continue — your dashboard data is safe.
            </span>
          </span>
        </div>
      )}
      <AuthForm mode="login" next={next} initialError={formError} initialEmail={params.email} />
    </AuthShell>
  );
}
