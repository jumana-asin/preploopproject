import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import AuthShell from "@/components/AuthShell";
import { ensureSeed } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/validate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create your account · PrepLoop",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; email?: string }>;
}) {
  await ensureSeed();
  const user = await getCurrentUser();
  const params = await searchParams;
  const next = safeNext(params.next, "/dashboard");
  if (user) redirect(next);

  return (
    <AuthShell
      title="Start practising free"
      subtitle="Create your workspace and run your first AI mock interview in under two minutes."
    >
      <AuthForm mode="register" next={next} initialError={params.error} initialEmail={params.email} />
    </AuthShell>
  );
}
