import Link from "next/link";
import { Icon } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="app-canvas grid min-h-screen place-items-center px-5">
      <div className="surface-card w-full max-w-md p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
          <Icon name="search" className="h-5 w-5" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">404</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">We could not find that page</h1>
        <p className="mt-2 text-sm text-slate-500">
          The session may have been deleted, or the link is out of date.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2">
          <Link href="/dashboard" className="btn btn-primary btn-sm">
            <Icon name="grid" className="h-3.5 w-3.5" />
            Go to dashboard
          </Link>
          <Link href="/dashboard/interviews" className="btn btn-secondary btn-sm">
            All sessions
          </Link>
        </div>
      </div>
    </main>
  );
}
