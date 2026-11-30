import QuestionBankView from "@/components/QuestionBankView";
import { requireUser } from "@/lib/auth";
import { getQuestionBank } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function QuestionsPage() {
  const user = await requireUser();
  const items = await getQuestionBank(user.id);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Question bank</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Your personal question library</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Generate role-specific questions, pull them from a resume, or write your own. Rehearse anything, any time.
        </p>
      </header>
      <QuestionBankView
        targetRole={user.targetRole}
        initialItems={items.map((item) => ({
          id: item.id,
          text: item.text,
          category: item.category,
          difficulty: item.difficulty,
          role: item.role,
          tags: item.tags ?? [],
          expectedPoints: item.expectedPoints ?? [],
          source: item.source,
          notes: item.notes,
          isSaved: item.isSaved,
        }))}
      />
    </div>
  );
}
