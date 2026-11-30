import { clamp } from "@/lib/format";

export type EvaluationQuestion = {
  text: string;
  category: string;
  difficulty: string;
  expectedPoints: string[];
};

export type EvaluationResult = {
  overall: number;
  relevance: number;
  clarity: number;
  depth: number;
  structure: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  modelAnswer: string;
  keywordsHit: string[];
  keywordsMissing: string[];
};

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "than", "that", "this", "these", "those",
  "to", "of", "in", "on", "for", "with", "as", "at", "by", "from", "is", "are", "was", "were",
  "be", "been", "being", "it", "its", "i", "we", "you", "they", "he", "she", "my", "our", "your",
  "their", "how", "what", "why", "when", "which", "who", "would", "could", "should", "can", "will",
  "do", "does", "did", "have", "has", "had", "about", "into", "over", "under", "up", "out", "also",
  "more", "most", "very", "just", "like", "use", "used", "using", "make", "made", "get", "got",
  "one", "two", "all", "any", "some", "not", "no", "so", "such", "there", "here", "them", "own",
  "each", "other", "yourself", "describe", "explain", "walk", "through", "tell", "give", "example",
]);

const FILLERS = [
  "um", "uh", "like", "basically", "you know", "kind of", "sort of", "stuff", "things",
  "i guess", "honestly", "literally", "actually",
];

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9+#.]{2,}/g) ?? [];
}

function significant(text: string): string[] {
  return Array.from(new Set(words(text).filter((word) => word.length > 3 && !STOPWORDS.has(word))));
}

function stem(word: string): string {
  const trimmed = word.length > 5 ? word.replace(/(ing|ies|ed|es|s)$/, "") : word;
  return trimmed.replace(/e$/, "");
}

function containsKeyword(answer: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(answer)) return true;
  const answerStems = new Set(words(answer).map(stem));
  return answerStems.has(stem(keyword)) || answerStems.has(keyword);
}

function bandFor(score: number): string {
  if (score >= 85) return "Excellent";
  if (score >= 74) return "Strong";
  if (score >= 62) return "Solid";
  if (score >= 48) return "Developing";
  return "Needs work";
}

function listPhrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export function evaluateAnswer(question: EvaluationQuestion, rawAnswer: string): EvaluationResult {
  const answer = rawAnswer.trim();
  const wordList = words(answer);
  const wordCount = wordList.length;
  const sentences = answer.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
  const sentenceCount = Math.max(sentences.length, 1);
  const avgSentence = wordCount / sentenceCount;
  const lower = answer.toLowerCase();

  const expected = question.expectedPoints.length
    ? question.expectedPoints
    : ["a clear structure", "a concrete example", "a measurable outcome"];

  const covered: string[] = [];
  const missed: string[] = [];
  let coverageSum = 0;
  for (const point of expected) {
    const keys = significant(point);
    if (!keys.length) continue;
    const hits = keys.filter((key) => containsKeyword(lower, key)).length;
    const needed = Math.max(1, Math.min(3, keys.length));
    const pointScore = Math.min(1, hits / needed);
    coverageSum += pointScore;
    if (pointScore >= 0.66) covered.push(point);
    else missed.push(point);
  }

  const coverage = expected.length ? coverageSum / expected.length : 0;
  const questionKeys = significant(question.text).slice(0, 8);
  const questionHits = questionKeys.filter((key) => containsKeyword(lower, key));
  const questionRelevance = questionKeys.length ? questionHits.length / questionKeys.length : 0.5;

  const fillerHits = FILLERS.filter((filler) => new RegExp(`\\b${filler}\\b`, "i").test(answer));
  const hasStructure = /(first|second|third|then|next|finally|because|so that|as a result|the outcome|situation|task|action|result|star|step)/i.test(answer);
  const hasMetrics = /\b\d+([.,]\d+)?\s*(%|percent|users|ms|seconds|hours|days|weeks|months|k|m|requests|tickets|people|engineers|teams|revenue|cost)?\b/i.test(answer);
  const hasExample = /(for example|for instance|in my|at my|when i|i built|i led|i worked|project|shipped)/i.test(answer);
  const hasTradeoff = /(trade-?off|however|but the downside|constraint|alternative|versus|instead)/i.test(answer);

  const lengthSignal = Math.min(1, wordCount / 110);
  let relevance = 42 + questionRelevance * 20 + coverage * 20 + (hasExample ? 6 : 0) + (hasTradeoff ? 3 : 0);
  if (wordCount < 12) relevance -= 20;
  if (wordCount > 320) relevance -= 6;

  let clarity =
    74 +
    (hasStructure ? 9 : 0) +
    Math.min(10, sentenceCount * 1.6) -
    fillerHits.length * 4 -
    Math.max(0, avgSentence - 30) * 1.3 +
    (wordCount >= 40 ? 6 : wordCount > 15 ? 0 : -12);

  let depth =
    36 +
    lengthSignal * 30 +
    coverage * 20 +
    (hasMetrics ? 6 : 0) +
    (hasTradeoff ? 4 : 0) +
    questionRelevance * 6;

  let structure =
    42 +
    (hasStructure ? 20 : 0) +
    Math.min(10, sentenceCount * 2) +
    coverage * 12 +
    (wordCount > 40 ? 5 : 0) -
    fillerHits.length * 2;

  if (wordCount === 0) {
    relevance = 0;
    clarity = 0;
    depth = 0;
    structure = 0;
  }

  relevance = clamp(relevance, wordCount === 0 ? 0 : 22);
  clarity = clamp(clarity, wordCount === 0 ? 0 : 25);
  depth = clamp(depth, wordCount === 0 ? 0 : 20);
  structure = clamp(structure, wordCount === 0 ? 0 : 22);
  const overall = clamp(relevance * 0.32 + clarity * 0.22 + depth * 0.24 + structure * 0.22, wordCount === 0 ? 0 : 20);

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (covered.length) {
    strengths.push(`Hit ${covered.length} of ${expected.length} core ideas the interviewer is listening for.`);
  }
  if (hasMetrics) {
    strengths.push("Used concrete, quantified detail — that makes the impact of your work believable.");
  }
  if (hasStructure) {
    strengths.push("Your answer follows a logical narrative, so the interviewer can follow your reasoning.");
  }
  if (hasExample) {
    strengths.push("Grounded the answer in a real example instead of staying purely theoretical.");
  }
  if (fillerHits.length === 0 && wordCount > 30) {
    strengths.push("Delivery is concise with no filler words — easy to listen to.");
  }
  if (wordCount >= 70) {
    strengths.push("Good depth without losing the main thread of the answer.");
  }
  if (strengths.length === 0) {
    strengths.push(
      wordCount === 0
        ? "You opened the question — the next step is committing to an answer."
        : "You gave the interviewer something to work with; the structure just needs sharpening.",
    );
  }

  if (missed.length) {
    improvements.push(`Work these ideas in: ${listPhrase(missed.slice(0, 3))}.`);
  }
  if (!hasMetrics) {
    improvements.push("Add one measurable outcome (latency, conversion, users, time saved) to prove the result.");
  }
  if (!hasStructure) {
    improvements.push("Use STAR or a 3-step structure: context → what you did → what happened.");
  }
  if (fillerHits.length > 0) {
    improvements.push(`Trim filler language (${fillerHits.slice(0, 4).join(", ")}) and pause instead.`);
  }
  if (wordCount < 45) {
    improvements.push("Aim for 60–120 words: name the approach, the trade-off, and the result.");
  }
  if (avgSentence > 32) {
    improvements.push("Break long sentences into shorter ones so the key point lands.");
  }
  if (!hasTradeoff && (question.category === "technical" || question.category === "system-design")) {
    improvements.push("Close with a trade-off or limitation to show senior-level judgement.");
  }
  if (improvements.length === 0) {
    improvements.push("Keep this answer and practise it aloud in under 90 seconds.");
  }

  const band = bandFor(overall);
  const summary =
    wordCount === 0
      ? "No answer recorded yet. Aim for a structured 60–120 word response."
      : `${band} answer. You covered ${covered.length}/${expected.length} of the key ideas and ${hasStructure ? "used a clear structure" : "wandered a little structurally"}. ${
          hasMetrics ? "The quantified detail is a standout." : "Adding numbers would make it far more convincing."
        } Relevance ${relevance} · Clarity ${clarity} · Depth ${depth} · Structure ${structure}.`;

  const opener =
    question.category === "behavioral" || question.category === "hr"
      ? "I'd answer this with STAR — one sentence of situation, the task I owned, the actions I personally took, then the measurable result."
      : question.category === "system-design"
        ? "I'd frame the problem first, then reason through the design out loud before committing to details."
        : "I'd lead with a one-sentence definition, then explain the mechanics, a real example, and the trade-off.";

  const pointLines = expected.map((point, index) => `${index + 1}. ${point[0]?.toUpperCase() ?? ""}${point.slice(1)}.`);
  const modelAnswer = `${opener}\n\nKey beats to hit:\n${pointLines.join("\n")}\n\nClose with: what changed because of your work, and what you'd do differently next time.`;

  return {
    overall,
    relevance,
    clarity,
    depth,
    structure,
    summary,
    strengths: strengths.slice(0, 4),
    improvements: improvements.slice(0, 4),
    modelAnswer,
    keywordsHit: covered.slice(0, 6),
    keywordsMissing: missed.slice(0, 6),
  };
}
