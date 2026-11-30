"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, Logo } from "@/components/ui";
import { initials } from "@/lib/format";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: "grid" },
  { href: "/dashboard/interviews", label: "Mock interviews", icon: "mic" },
  { href: "/dashboard/questions", label: "Question bank", icon: "library" },
  { href: "/dashboard/resumes", label: "Resumes", icon: "file" },
  { href: "/dashboard/job-descriptions", label: "Job targets", icon: "target" },
  { href: "/dashboard/progress", label: "Performance", icon: "trend" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar({
  user,
  openAccess = false,
}: {
  user: { name: string; email: string; targetRole: string; experienceLevel: string; role: string };
  openAccess?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    // Navigate with the router; fall back to a document navigation only if the
    // router cannot commit, so logout never leaves the user stuck.
    router.replace("/login");
    window.setTimeout(() => {
      if (!window.location.pathname.startsWith("/login")) {
        try {
          window.location.assign("/login");
        } catch {
          /* blocked: the server will redirect on the next protected request */
        }
      }
    }, 1500);
  }

  const items = user.role === "admin" ? [...NAV, { href: "/dashboard/admin", label: "Admin", icon: "shield" }] : NAV;
  const nav = (
    <nav className="space-y-1">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="nav-link" data-active={isActive(pathname, item.href)}>
          <Icon name={item.icon} className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );

  const panel = (
    <div className="flex h-full flex-col bg-[#0b1020] px-4 py-5">
      <div className="flex items-center justify-between px-1">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-6 px-1">
        <Link
          href="/dashboard/interviews/new"
          className="btn w-full bg-white/10 text-white ring-1 ring-white/10 hover:bg-white/15"
        >
          <Icon name="plus" className="h-4 w-4" />
          New mock interview
        </Link>
      </div>

      <p className="mt-7 px-3 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-slate-500">
        Workspace
      </p>
      <div className="mt-2">{nav}</div>

      <div className="mt-auto space-y-3 pt-6">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-2 text-[0.7rem] font-semibold text-indigo-200">
            <Icon name="target" className="h-3.5 w-3.5" />
            Preparing for
          </div>
          <p className="mt-1 truncate text-sm font-medium text-white">{user.targetRole}</p>
          <p className="text-[0.7rem] text-slate-400">
            {user.experienceLevel}
            {user.role === "admin" && (
              <span className="ml-1.5 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-indigo-200">
                admin
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-400 to-fuchsia-500 text-[0.7rem] font-semibold text-white">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-[0.68rem] text-slate-400">{user.email}</p>
          </div>
          {!openAccess && (
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              aria-label="Sign out"
              title="Sign out"
            >
              <Icon name="logout" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{panel}</aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          aria-label="Open navigation"
        >
          <Icon name="menu" className="h-5 w-5" />
        </button>
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white">
            <Icon name="brain" className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            Prep<span className="text-indigo-600">Loop</span>
          </span>
        </Link>
        <Link
          href="/dashboard/interviews/new"
          className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-white"
          aria-label="New mock interview"
        >
          <Icon name="plus" className="h-4 w-4" />
        </Link>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Close navigation overlay"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-rise shadow-2xl">{panel}</div>
        </div>
      )}
    </>
  );
}
