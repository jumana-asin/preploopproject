export const CATEGORIES = ["technical", "hr", "behavioral", "system-design"] as const;
export type Category = (typeof CATEGORIES)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const INTERVIEW_TYPES = ["mixed", "technical", "hr", "behavioral", "system-design"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const CATEGORY_LABELS: Record<string, string> = {
  technical: "Technical",
  hr: "HR & Culture",
  behavioral: "Behavioral",
  "system-design": "System design",
  mixed: "Mixed round",
};

export const CATEGORY_STYLES: Record<string, string> = {
  technical: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  hr: "bg-amber-50 text-amber-700 ring-amber-200",
  behavioral: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "system-design": "bg-violet-50 text-violet-700 ring-violet-200",
  mixed: "bg-slate-100 text-slate-700 ring-slate-200",
};

export const DIFFICULTY_STYLES: Record<string, string> = {
  easy: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  medium: "bg-sky-50 text-sky-700 ring-sky-200",
  hard: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function label(value: string | null | undefined): string {
  if (!value) return "—";
  return CATEGORY_LABELS[value] ?? value.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function scoreBand(score: number): { label: string; tone: string; bar: string } {
  if (score >= 85) return { label: "Interview ready", tone: "text-emerald-600", bar: "bg-emerald-500" };
  if (score >= 70) return { label: "On track", tone: "text-indigo-600", bar: "bg-indigo-500" };
  if (score >= 55) return { label: "Developing", tone: "text-amber-600", bar: "bg-amber-500" };
  return { label: "Needs practice", tone: "text-rose-600", bar: "bg-rose-500" };
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatShortDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function relativeTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function resumeSkillsFromContent(content: string, known: string[] = []): string[] {
  const dictionary = [
    "React",
    "Next.js",
    "TypeScript",
    "JavaScript",
    "Node.js",
    "Express",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "Redis",
    "GraphQL",
    "REST",
    "Docker",
    "Kubernetes",
    "AWS",
    "GCP",
    "Azure",
    "Python",
    "Django",
    "Java",
    "Spring Boot",
    "Go",
    "C++",
    "Tailwind",
    "Figma",
    "Jest",
    "Playwright",
    "CI/CD",
    "Kafka",
    "Spark",
    "SQL",
    "Airflow",
    "dbt",
    "Tableau",
    "PyTorch",
    "TensorFlow",
    "Microservices",
    "System Design",
    "Accessibility",
    "Performance",
    "Leadership",
    "Stakeholder Management",
    "Agile",
    "A/B Testing",
    "Analytics",
    "Product Strategy",
  ];
  const found = new Set(known);
  for (const skill of dictionary) {
    const pattern = new RegExp(`(^|[^a-z0-9+#.])${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9+#.]|$)`, "i");
    if (pattern.test(content)) found.add(skill);
  }
  return Array.from(found).slice(0, 18);
}
