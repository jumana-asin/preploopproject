import type { Category, Difficulty, InterviewType } from "@/lib/format";

export type GeneratedQuestion = {
  text: string;
  category: Category;
  difficulty: Difficulty;
  expectedPoints: string[];
};

type Template = {
  id: string;
  category: Category;
  difficulty: Difficulty;
  text: string;
  points: string[];
};

const TEMPLATES: Template[] = [
  {
    id: "t-debug",
    category: "technical",
    difficulty: "medium",
    text: "A feature you shipped for the {{role}} team suddenly became 5x slower in production. Walk me through how you investigate it.",
    points: [
      "reproduce the issue and check dashboards, logs, traces",
      "form a hypothesis and isolate the slow path",
      "fix the root cause and add a regression test",
      "quantify the improvement after the fix",
    ],
  },
  {
    id: "t-fundamentals",
    category: "technical",
    difficulty: "easy",
    text: "Explain the difference between a process and a thread, and where you have had to think about that distinction as a {{role}}.",
    points: [
      "process isolation versus shared memory in threads",
      "cost of context switching and shared state",
      "concrete example such as a request worker pool",
      "trade-off between parallelism and complexity",
    ],
  },
  {
    id: "t-stack",
    category: "technical",
    difficulty: "medium",
    text: "Which part of your stack do you feel least confident about, and how are you closing that gap?",
    points: [
      "honest self-assessment with a specific area",
      "concrete learning steps already taken",
      "how you applied the new knowledge",
      "how you ask for help when stuck",
    ],
  },
  {
    id: "t-testing",
    category: "technical",
    difficulty: "medium",
    text: "How do you decide what to unit test versus what to cover with an end-to-end test?",
    points: [
      "test the pyramid and cost of feedback",
      "unit tests for logic and edge cases",
      "end-to-end tests for critical user journeys",
      "avoid brittle tests and flaky suites",
    ],
  },
  {
    id: "t-data",
    category: "technical",
    difficulty: "hard",
    text: "Two services need the same data and both are writing to it. How do you avoid inconsistent state?",
    points: [
      "single owner of the data and clear boundaries",
      "idempotency and optimistic concurrency",
      "events or transactions with compensating actions",
      "monitoring and reconciliation for drift",
    ],
  },
  {
    id: "t-debug-browser",
    category: "technical",
    difficulty: "medium",
    text: "A user reports a bug you cannot reproduce locally. What is your process?",
    points: [
      "gather environment, steps, and user details",
      "observability: logs, session replay, error tracking",
      "narrow with feature flags or synthetic reproduction",
      "ship a guard and follow up with the reporter",
    ],
  },
  {
    id: "t-code-review",
    category: "technical",
    difficulty: "easy",
    text: "What does a great code review look like to you, both when you give one and when you receive one?",
    points: [
      "small focused pull requests",
      "comment on correctness, clarity, and risk",
      "separate blocking feedback from nits",
      "kind, specific language and fast turnaround",
    ],
  },
  {
    id: "t-performance",
    category: "technical",
    difficulty: "hard",
    text: "You need to cut page load time by half in six weeks. How do you prioritise the work?",
    points: [
      "measure with real-user metrics and budgets",
      "find the biggest cost: payload, network, or render",
      "ship highest-leverage fixes first",
      "prove impact with before and after numbers",
    ],
  },
  {
    id: "t-api",
    category: "technical",
    difficulty: "medium",
    text: "How would you design the API layer between a web client and three internal services?",
    points: [
      "clear resource boundaries and versioning",
      "authentication, rate limiting, and validation",
      "caching and pagination strategy",
      "error contracts and observability",
    ],
  },
  {
    id: "t-skill",
    category: "technical",
    difficulty: "medium",
    text: "Your resume highlights {{skill}}. Describe the hardest problem you solved with it and how you measured success.",
    points: [
      "specific problem and constraints",
      "why {{skill}} was the right tool",
      "your personal contribution and decisions",
      "measurable outcome and what you learned",
    ],
  },
  {
    id: "t-skill-depth",
    category: "technical",
    difficulty: "hard",
    text: "If a teammate challenged your choice of {{skill}} for a new project, how would you defend or change your mind?",
    points: [
      "state the requirements and constraints",
      "compare realistic alternatives",
      "acknowledge trade-offs and risks",
      "describe an experiment or decision criteria",
    ],
  },
  {
    id: "b-conflict",
    category: "behavioral",
    difficulty: "medium",
    text: "Tell me about a time you disagreed with a teammate or manager on a technical decision. How did it end?",
    points: [
      "specific situation and what was at stake",
      "how you listened and shared evidence",
      "the resolution and who decided",
      "what you learned about collaboration",
    ],
  },
  {
    id: "b-deadline",
    category: "behavioral",
    difficulty: "medium",
    text: "Describe a project that slipped. What did you do when it became clear the date was at risk?",
    points: [
      "early warning signs you spotted",
      "how you communicated and re-scoped",
      "the trade-offs you made",
      "the outcome and process change afterwards",
    ],
  },
  {
    id: "b-failure",
    category: "behavioral",
    difficulty: "easy",
    text: "Tell me about a mistake you made that had real consequences. What changed in how you work?",
    points: [
      "own the mistake without blaming others",
      "impact and how you contained it",
      "root cause you fixed",
      "the durable habit you built afterwards",
    ],
  },
  {
    id: "b-impact",
    category: "behavioral",
    difficulty: "hard",
    text: "What is the most impactful thing you have shipped as a {{role}}? Convince me with specifics.",
    points: [
      "the problem and why it mattered to the business",
      "your specific contribution and scope",
      "quantified result such as revenue or time saved",
      "how you influenced others to get it shipped",
    ],
  },
  {
    id: "b-feedback",
    category: "behavioral",
    difficulty: "medium",
    text: "Tell me about the toughest feedback you have received. How did you act on it?",
    points: [
      "the feedback in specific terms",
      "your honest first reaction",
      "concrete actions you took",
      "evidence the behaviour actually changed",
    ],
  },
  {
    id: "b-priorities",
    category: "behavioral",
    difficulty: "medium",
    text: "You have three high-priority requests and capacity for one. How do you choose?",
    points: [
      "explicit criteria such as impact and risk",
      "stakeholder alignment and transparency",
      "what you deferred and why",
      "how you communicated the trade-off",
    ],
  },
  {
    id: "b-mentoring",
    category: "behavioral",
    difficulty: "easy",
    text: "Describe a moment you helped someone else level up. What did you actually change?",
    points: [
      "the person and the challenge they had",
      "how you diagnosed the gap",
      "the support or structure you provided",
      "their result and your takeaway",
    ],
  },
  {
    id: "h-why",
    category: "hr",
    difficulty: "easy",
    text: "Why this company and this {{role}} role specifically? What made you apply?",
    points: [
      "specific product or mission motivation",
      "alignment with your strengths",
      "what you want to learn in the role",
      "thoughtful questions about the team",
    ],
  },
  {
    id: "h-strength",
    category: "hr",
    difficulty: "easy",
    text: "What is the skill you are known for on your team, and what is the evidence?",
    points: [
      "a concrete, relevant strength",
      "an example with measurable impact",
      "how others rely on it",
      "how you keep it sharp",
    ],
  },
  {
    id: "h-weakness",
    category: "hr",
    difficulty: "medium",
    text: "What is a genuine gap you are working on right now?",
    points: [
      "an honest, non-fatal gap",
      "the steps you are taking",
      "the feedback that prompted it",
      "progress you can point to",
    ],
  },
  {
    id: "h-goals",
    category: "hr",
    difficulty: "medium",
    text: "Where do you want to be in three years, and how does this role fit that path?",
    points: [
      "a coherent direction, not a title chase",
      "skills you want to build",
      "how this role accelerates it",
      "commitment to the team's current needs",
    ],
  },
  {
    id: "h-salary",
    category: "hr",
    difficulty: "hard",
    text: "What are your salary expectations for this role?",
    points: [
      "researched range not a single number",
      "total compensation and level context",
      "flexibility framed around the role",
      "curiosity about the band for the level",
    ],
  },
  {
    id: "h-availability",
    category: "hr",
    difficulty: "easy",
    text: "How do you organise your week when priorities shift daily?",
    points: [
      "a simple prioritisation system",
      "how you protect focus time",
      "how you communicate changes",
      "an example of a week that worked",
    ],
  },
  {
    id: "h-collaboration",
    category: "hr",
    difficulty: "medium",
    text: "How do you prefer to receive feedback, and how has that preference changed?",
    points: [
      "specific useful feedback and how you ask for it",
      "directness with context",
      "how you act on it quickly",
      "an example of behaviour change",
    ],
  },
  {
    id: "s-url",
    category: "system-design",
    difficulty: "medium",
    text: "Design a URL shortener for a product with 10 million links. What are the core components?",
    points: [
      "id generation or hashing strategy",
      "storage and index design",
      "read-heavy caching and CDN",
      "analytics and abuse handling",
    ],
  },
  {
    id: "s-feed",
    category: "system-design",
    difficulty: "hard",
    text: "Design a notification service that fans out email, push, and in-app messages.",
    points: [
      "queue based decoupling and workers",
      "per-user preferences and deduplication",
      "retries, dead letter queues, idempotency",
      "observability and rate limits",
    ],
  },
  {
    id: "s-scale",
    category: "system-design",
    difficulty: "medium",
    text: "A single database is becoming the bottleneck of your product. What is your plan?",
    points: [
      "measure the bottleneck and read/write split",
      "indexing and query tuning first",
      "caching and read replicas",
      "sharding or service extraction trade-offs",
    ],
  },
  {
    id: "s-collab",
    category: "system-design",
    difficulty: "hard",
    text: "Design a real-time collaborative document editor at a high level.",
    points: [
      "conflict resolution model such as CRDT or OT",
      "websocket gateway and presence",
      "persistence and version snapshots",
      "offline support and failure recovery",
    ],
  },
];

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function pickSkill(role: string, skills: string[], offset: number): string {
  if (skills.length) return skills[offset % skills.length];
  const defaults: Record<string, string[]> = {
    frontend: ["React", "TypeScript", "accessibility"],
    backend: ["PostgreSQL", "Node.js", "caching"],
    "full": ["TypeScript", "PostgreSQL", "API design"],
    data: ["SQL", "Python", "Airflow"],
    product: ["roadmaps", "analytics", "stakeholder alignment"],
    design: ["Figma", "user research", "design systems"],
  };
  const lower = role.toLowerCase();
  const key = Object.keys(defaults).find((entry) => lower.includes(entry)) ?? "full";
  const list = defaults[key];
  return list[offset % list.length];
}

function fill(template: Template, role: string, skill: string): GeneratedQuestion {
  const replace = (value: string) => value.replace(/\{\{role\}\}/g, role).replace(/\{\{skill\}\}/g, skill);
  return {
    text: replace(template.text),
    category: template.category,
    difficulty: template.difficulty,
    expectedPoints: template.points.map(replace),
  };
}

function distribution(type: InterviewType): Record<Category, number> {
  switch (type) {
    case "technical":
      return { technical: 0.75, "system-design": 0.25, behavioral: 0, hr: 0 };
    case "hr":
      return { hr: 0.6, behavioral: 0.4, technical: 0, "system-design": 0 };
    case "behavioral":
      return { behavioral: 0.65, hr: 0.35, technical: 0, "system-design": 0 };
    case "system-design":
      return { "system-design": 0.7, technical: 0.3, behavioral: 0, hr: 0 };
    default:
      return { technical: 0.4, behavioral: 0.3, hr: 0.2, "system-design": 0.1 };
  }
}

export function generateInterviewQuestions(options: {
  role: string;
  interviewType: InterviewType;
  difficulty: Difficulty;
  count: number;
  skills?: string[];
  seed?: string;
}): GeneratedQuestion[] {
  const { role, interviewType, difficulty, count } = options;
  const skills = options.skills ?? [];
  const weights = distribution(interviewType);
  const seed = hashSeed(`${options.seed ?? ""}${role}${interviewType}${difficulty}`);

  const ranked = [...TEMPLATES].sort((a, b) => {
    const aScore = hashSeed(`${seed}-${a.id}`) + (a.difficulty === difficulty ? 3 : 0);
    const bScore = hashSeed(`${seed}-${b.id}`) + (b.difficulty === difficulty ? 3 : 0);
    return bScore - aScore;
  });

  const chosen: Template[] = [];
  const order: Category[] = [];
  for (let index = 0; index < count; index += 1) {
    let bestCategory: Category = "technical";
    let bestWeight = -1;
    for (const category of Object.keys(weights) as Category[]) {
      const used = order.filter((entry) => entry === category).length;
      const target = weights[category] * count;
      const deficit = target - used + (weights[category] > 0 ? 0.15 : -10);
      if (deficit > bestWeight) {
        bestWeight = deficit;
        bestCategory = category;
      }
    }
    order.push(bestCategory);
  }

  const used = new Set<string>();
  order.forEach((category, index) => {
    const skill = pickSkill(role, skills, index);
    const candidate =
      ranked.find((template) => template.category === category && !used.has(template.id)) ??
      ranked.find((template) => !used.has(template.id));
    if (candidate) {
      used.add(candidate.id);
      chosen.push(candidate);
    }
  });

  return chosen.map((template, index) => fill(template, role, pickSkill(role, skills, index)));
}

export function generateQuestionBankItems(options: {
  role: string;
  category: Category;
  count: number;
  skills?: string[];
  seed?: string;
}): GeneratedQuestion[] {
  const { role, category, count } = options;
  const skills = options.skills ?? [];
  const seed = hashSeed(`${options.seed ?? ""}${role}${category}`);
  const pool = TEMPLATES.filter((template) => template.category === category).sort(
    (a, b) => hashSeed(`${seed}-${a.id}`) - hashSeed(`${seed}-${b.id}`),
  );
  const fallback = TEMPLATES.filter((template) => template.category !== category);
  const list = [...pool, ...fallback].slice(0, count);
  return list.map((template, index) => fill(template, role, pickSkill(role, skills, index)));
}
