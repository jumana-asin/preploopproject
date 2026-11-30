import type { ReactNode } from "react";
import Sidebar from "@/components/Sidebar";
import { ensureSeed } from "@/db/seed";
import { requireUser } from "@/lib/auth";
import { isDevAuthBypassEnabled } from "@/lib/dev-auth-bypass";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await ensureSeed();
  const user = await requireUser();

  return (
    <div className="app-canvas min-h-screen">
      <Sidebar
        openAccess={isDevAuthBypassEnabled()}
        user={{
          name: user.name,
          email: user.email,
          targetRole: user.targetRole,
          experienceLevel: user.experienceLevel,
          role: user.role,
        }}
      />
      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
