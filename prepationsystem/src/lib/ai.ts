/**
 * Shared AI provider layer.
 *
 * A provider is used only when its API key is present in the server environment.
 * Supported (auto-detected, in priority order):
 *   OPENAI_API_KEY        -> https://api.openai.com/v1        (OPENAI_MODEL, OPENAI_BASE_URL)
 *   ANTHROPIC_API_KEY     -> https://api.anthropic.com/v1     (ANTHROPIC_MODEL)
 *   GEMINI_API_KEY        -> generativelanguage.googleapis.com (GEMINI_MODEL)
 *   OPENROUTER_API_KEY    -> https://openrouter.ai/api/v1     (OPENROUTER_MODEL)
 *   GROQ_API_KEY          -> https://api.groq.com/openai/v1   (GROQ_MODEL)
 *
 * Keys are only ever read on the server. Nothing here is exported to the client bundle.
 */

export type AiProviderName = "openai" | "anthropic" | "gemini" | "openrouter" | "groq";

export type AiProvider = {
  name: AiProviderName;
  apiKey: string;
  model: string;
  baseUrl: string;
};

export function getAiProvider(): AiProvider | null {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      name: "openai",
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      baseUrl: (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, ""),
    };
  }
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    return {
      name: "anthropic",
      apiKey: anthropicKey,
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-sonnet-latest",
      baseUrl: "https://api.anthropic.com/v1",
    };
  }
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (geminiKey) {
    return {
      name: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    };
  }
  const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openrouterKey) {
    return {
      name: "openrouter",
      apiKey: openrouterKey,
      model: process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-4o-mini",
      baseUrl: "https://openrouter.ai/api/v1",
    };
  }
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    return {
      name: "groq",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
      baseUrl: "https://api.groq.com/openai/v1",
    };
  }
  return null;
}

export function aiStatus(): { configured: boolean; provider: string; model: string; mode: "ai" | "local" } {
  const provider = getAiProvider();
  if (!provider) {
    return { configured: false, provider: "local", model: "rubric-engine-v1", mode: "local" };
  }
  return { configured: true, provider: provider.name, model: provider.model, mode: "ai" };
}

export class AiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiError";
  }
}

const TIMEOUT_MS = 45_000;

async function callOpenAiCompatible(
  provider: AiProvider,
  system: string,
  user: string,
  maxTokens: number,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.6,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new AiError(`Provider ${provider.name} returned ${response.status}. ${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new AiError(`Provider ${provider.name} returned an empty response.`);
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropic(provider: AiProvider, system: string, user: string, maxTokens: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${provider.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": provider.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: provider.model,
        max_tokens: maxTokens,
        temperature: 0.6,
        system,
        messages: [{ role: "user", content: `${user}\n\nReturn only valid JSON.` }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new AiError(`Provider anthropic returned ${response.status}. ${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.find((part) => part.type === "text")?.text;
    if (!text) throw new AiError("Provider anthropic returned an empty response.");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(provider: AiProvider, system: string, user: string, maxTokens: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `${provider.baseUrl}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: `${user}\n\nReturn only valid JSON.` }] }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
      },
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new AiError(`Provider gemini returned ${response.status}. ${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("");
    if (!text) throw new AiError("Provider gemini returned an empty response.");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new AiError("The AI response was not valid JSON.");
  }
}

/**
 * Runs a JSON-mode completion against the configured provider.
 * Throws AiError when no provider is configured or the call fails, so callers can
 * fall back to the deterministic rubric engine and label the result honestly.
 */
export async function aiJson<T>(options: {
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<{ data: T; provider: string; model: string }> {
  const provider = getAiProvider();
  if (!provider) {
    throw new AiError("No AI provider is configured. Set OPENAI_API_KEY (or ANTHROPIC_API_KEY / GEMINI_API_KEY).");
  }
  const maxTokens = options.maxTokens ?? 1600;
  const raw =
    provider.name === "anthropic"
      ? await callAnthropic(provider, options.system, options.user, maxTokens)
      : provider.name === "gemini"
        ? await callGemini(provider, options.system, options.user, maxTokens)
        : await callOpenAiCompatible(provider, options.system, options.user, maxTokens);
  return { data: extractJson(raw) as T, provider: provider.name, model: provider.model };
}

export function safeNumber(value: unknown, fallback = 0, min = 0, max = 100): number {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export function safeStringArray(value: unknown, limit = 8): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (typeof entry === "string" ? entry.trim() : String(entry ?? "").trim()))
    .filter(Boolean)
    .slice(0, limit);
}

export function safeString(value: unknown, fallback = "", limit = 4000): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, limit) : fallback;
}
