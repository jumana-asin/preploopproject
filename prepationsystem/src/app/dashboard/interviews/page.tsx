import Link from "next/link";
import SessionsView from "@/components/SessionsView";
import { Icon } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getSessionSummaries } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function InterviewsPage() {
  const user = await requireUser();
  const sessions = await getSessionSummaries(user.id);

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Mock interviews</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Practise the real thing</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Every session is generated for your role and scored question by question.
          </p>
        </div>
        <Link href="/dashboard/interviews/new" className="btn btn-primary">
          <Icon name="plus" className="h-4 w-4" />
          New mock interview
        </Link>
      </header>
      <SessionsView sessions={sessions} />
    </div>
  );
}
