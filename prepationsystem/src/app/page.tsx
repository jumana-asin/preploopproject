import Link from "next/link";
import DemoLogin from "@/components/DemoLogin";
import { Badge, CategoryBars, Icon, MetricBar, ScoreRing, TrendChart } from "@/components/ui";
import { redirect } from "next/navigation";
import { ensureSeed } from "@/db/seed";
import { getCurrentUser } from "@/lib/auth";
import { isDevAuthBypassEnabled } from "@/lib/dev-auth-bypass";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: "sparkles",
    title: "Personalised question generation",
    text: "Every mock is generated for your target role, experience level and focus areas — no generic lists to memorise.",
  },
  {
    icon: "file",
    title: "Resume-based questions",
    text: "Upload your resume and PrepLoop probes the claims on it, the way a real interviewer would.",
  },
  {
    icon: "target",
    title: "Real-time answer evaluation",
    text: "Relevance, clarity, depth and structure are scored the moment you submit, with strengths and fixes.",
  },
  {
    icon: "mic",
    title: "Technical + HR practice",
    text: "Debugging, fundamentals, system design, behavioural STAR stories and culture-fit rounds in one loop.",
  },
  {
    icon: "trend",
    title: "Performance tracking",
    text: "Trend lines, category breakdowns and dimension averages show exactly where to spend your prep time.",
  },
  {
    icon: "shield",
    title: "Interview readiness score",
    text: "One honest number, recalculated after every session, so you know when you are actually ready.",
  },
];

const STEPS = [
  { title: "Set your target", text: "Pick the role, round type and difficulty — or attach a resume to unlock resume probes." },
  { title: "Answer realistically", text: "One question at a time, with a timer. Write it out the way you would say it." },
  { title: "Fix, repeat, measure", text: "Get scored feedback and model answer beats, then watch your readiness climb." },
];

const SAMPLE_QUESTION =
  "Your resume mentions cutting p95 load time by 42%. Walk me through how you measured that and what the biggest win was.";

export default async function LandingPage() {
  await ensureSeed();
  // OPEN ACCESS MODE: no login page — the root URL is the app itself.
  if (isDevAuthBypassEnabled()) redirect("/dashboard");
  const user = await getCurrentUser();

  return (
    <div className="app-canvas min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/25">
              <Icon name="brain" className="h-5 w-5" />
            </span>
            <span className="text-[1.05rem] font-semibold tracking-tight text-slate-900">
              Prep<span className="text-indigo-600">Loop</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-slate-900">Features</a>
            <a href="#how" className="transition hover:text-slate-900">How it works</a>
            <a href="#coach" className="transition hover:text-slate-900">AI coach</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href={user ? "/dashboard" : "/login"} className="btn btn-ghost">
              {user ? "Dashboard" : "Sign in"}
            </Link>
            <Link href={user ? "/dashboard/interviews/new" : "/register"} className="btn btn-primary btn-sm sm:px-4 sm:py-2.5">
              {user ? "New mock" : "Get started"}
              <Icon name="arrow-right" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-24 lg:pt-20">
          <div className="animate-rise">
            <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-100">
              <Icon name="sparkles" className="h-3 w-3" />
              AI interview coach · live evaluation
            </Badge>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-slate-950 sm:text-5xl lg:text-[3.4rem]">
              Walk into your next interview
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                {" "}
                already prepared.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              PrepLoop runs realistic AI mock interviews for technical and HR rounds, scores every answer in
              seconds, and turns the feedback into a readiness score you can actually track.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary px-5 py-3 text-sm">
                {user ? "Go to dashboard" : "Start practising free"}
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <div className="sm:w-52">
                <DemoLogin label="Try the demo workspace" />
              </div>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />
                No credit card
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />
                Technical + HR rounds
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />
                Feedback in seconds
              </span>
            </div>
          </div>

          <div className="relative animate-rise">
            <div className="pointer-events-none absolute -inset-4 rounded-[32px] bg-gradient-to-br from-indigo-200/60 via-violet-200/40 to-fuchsia-200/50 blur-2xl" />
            <div className="surface-card relative overflow-hidden p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-indigo-600">
                    AI feedback · Technical round
                  </p>
                  <p className="mt-1.5 max-w-[19rem] text-sm font-medium leading-snug text-slate-900">
                    {SAMPLE_QUESTION}
                  </p>
                </div>
                <ScoreRing score={82} size={92} stroke={8} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                <MetricBar label="Relevance" value={88} />
                <MetricBar label="Clarity" value={79} />
                <MetricBar label="Depth" value={84} />
                <MetricBar label="Structure" value={77} />
              </div>

              <div className="mt-4 space-y-2">
                <div className="rounded-xl bg-emerald-50/80 p-3 ring-1 ring-emerald-100">
                  <p className="flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                    <Icon name="check" className="h-3 w-3" /> What worked
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                    Solid structure. You separated the measurement tooling from the fix and quantified the outcome.
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/80 p-3 ring-1 ring-amber-100">
                  <p className="flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-amber-700">
                    <Icon name="bulb" className="h-3 w-3" /> Next time
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    Name the trade-off you rejected — interviewers use that to judge seniority.
                  </p>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-6 -left-3 hidden w-56 rotate-[-2deg] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10 sm:block">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-slate-400">Readiness</p>
              <div className="mt-1 flex items-end justify-between">
                <span className="text-2xl font-semibold text-slate-900">76%</span>
                <span className="mb-1 flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[0.62rem] font-semibold text-emerald-600">
                  <Icon name="trend" className="h-2.5 w-2.5" /> +11 this month
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-[76%] rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" />
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="border-y border-slate-200/70 bg-white/70">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Everything in one loop</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                A coach for every part of the interview
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                From the first technical screen to the final culture-fit conversation, PrepLoop gives you reps,
                scoring and a concrete list of things to fix.
              </p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <div key={feature.title} className="surface-card p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                    <Icon name={feature.icon} className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-slate-900">{feature.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{feature.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto w-full max-w-6xl px-5 py-16 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">How it works</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Three steps. Every single session.
              </h2>
              <div className="mt-7 space-y-5">
                {STEPS.map((step, index) => (
                  <div key={step.title} className="flex gap-4">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{step.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-500">{step.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link href="/register" className="btn btn-primary mt-8">
                Run my first mock interview
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            </div>

            <div id="coach" className="surface-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Your performance</p>
                  <p className="text-xs text-slate-500">Last 8 sessions · technical & behavioural</p>
                </div>
                <Badge className="bg-violet-50 text-violet-700 ring-violet-100">On track</Badge>
              </div>
              <TrendChart
                data={[
                  { date: "2026-01-04", score: 48 },
                  { date: "2026-01-11", score: 55 },
                  { date: "2026-01-19", score: 62 },
                  { date: "2026-01-27", score: 68 },
                  { date: "2026-02-02", score: 74 },
                  { date: "2026-02-09", score: 81 },
                ]}
              />
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <CategoryBars
                  categories={[
                    { category: "technical", average: 78, count: 14 },
                    { category: "behavioral", average: 71, count: 9 },
                    { category: "hr", average: 83, count: 6 },
                  ]}
                />
                <div className="space-y-3">
                  <MetricBar label="Relevance" value={82} />
                  <MetricBar label="Clarity" value={74} />
                  <MetricBar label="Depth" value={69} />
                  <MetricBar label="Structure" value={77} />
                  <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-100">
                    <span className="font-semibold text-slate-900">Coach focus:</span> your depth dips on
                    system-design prompts. Add one trade-off per answer.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 pb-20 lg:px-8">
          <div className="relative overflow-hidden rounded-[28px] bg-[#0b1020] px-7 py-12 text-white sm:px-12">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-3xl" />
            <div className="relative flex flex-col items-start justify-between gap-7 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  Your next interview is already scheduled. Be ready for it.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Join students, fresh graduates and working professionals who practise with PrepLoop instead of
                  guessing what the panel will ask.
                </p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link href="/register" className="btn btn-primary px-5 py-3">
                  Create free account
                  <Icon name="arrow-right" className="h-4 w-4" />
                </Link>
                <div className="sm:w-52">
                  <DemoLogin
                    label="Open demo"
                    className="btn w-full border-white/15 bg-white/10 px-5 py-3 text-white hover:bg-white/15"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row lg:px-8">
          <p>© {new Date().getFullYear()} PrepLoop. Practice smarter, interview calmer.</p>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-slate-800">Sign in</Link>
            <Link href="/register" className="hover:text-slate-800">Create account</Link>
            <a href="#features" className="hover:text-slate-800">Features</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
