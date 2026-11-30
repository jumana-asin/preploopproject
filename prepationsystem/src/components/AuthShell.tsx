import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Logo } from "@/components/ui";

const HIGHLIGHTS = [
  { icon: "sparkles", title: "Adaptive questions", text: "Generated from your target role, resume and past weak spots." },
  { icon: "target", title: "Real-time scoring", text: "Relevance, clarity, depth and structure scored after every answer." },
  { icon: "trend", title: "Readiness tracking", text: "A single readiness score that moves as you improve." },
];

export default function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="app-canvas min-h-screen">
      <div className="mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
        <section className="hidden lg:block">
          <div className="relative overflow-hidden rounded-[28px] bg-[#0b1020] p-9 text-white shadow-[0_40px_80px_-40px_rgba(15,23,42,0.65)]">
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
            <Link href="/" className="relative">
              <Logo />
            </Link>
            <h2 className="relative mt-10 text-3xl font-semibold leading-tight tracking-tight">
              Practise the interview
              <br />
              before it counts.
            </h2>
            <p className="relative mt-3 max-w-sm text-sm leading-relaxed text-slate-300">
              PrepLoop runs realistic mock interviews, scores every answer like a hiring panel, and tells you
              exactly what to fix before the real thing.
            </p>
            <ul className="relative mt-8 space-y-4">
              {HIGHLIGHTS.map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-indigo-200 ring-1 ring-white/10">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="text-xs leading-relaxed text-slate-400">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="relative mt-9 rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs leading-relaxed text-slate-300">
                “My structure score went from 41 to 84 in three weeks. I stopped rambling and started closing with
                outcomes — I got the offer.”
              </p>
              <p className="mt-2 text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-indigo-300">
                Priya N. · Frontend Engineer
              </p>
            </div>
          </div>
        </section>

        <section className="w-full">
          <div className="mb-6 lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white">
                <Icon name="brain" className="h-5 w-5" />
              </span>
              <span className="text-lg font-semibold tracking-tight text-slate-900">
                Prep<span className="text-indigo-600">Loop</span>
              </span>
            </Link>
          </div>
          <div className="surface-card p-6 sm:p-8">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
          <p className="mt-4 text-center text-xs text-slate-400">
            Demo credentials: <span className="font-medium text-slate-600">demo@preploop.ai</span> /{" "}
            <span className="font-medium text-slate-600">demo1234</span>
          </p>
        </section>
      </div>
    </main>
  );
}
