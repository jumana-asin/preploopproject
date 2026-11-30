export type FieldErrors = Record<string, string>;

export class ValidationError extends Error {
  fields: FieldErrors;
  status: number;
  constructor(message: string, fields: FieldErrors = {}, status = 400) {
    super(message);
    this.name = "ValidationError";
    this.fields = fields;
    this.status = status;
  }
}

export function fail(message: string, fields: FieldErrors = {}, status = 400) {
  return Response.json({ error: message, fields }, { status });
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }
}

export function isValidEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(value);
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 200) return "Password must be shorter than 200 characters.";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function text(value: unknown, max = 5000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const candidate = typeof value === "string" ? value : "";
  return (allowed as readonly string[]).includes(candidate) ? (candidate as T) : fallback;
}

export function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/** Safely returns a safe internal redirect target, preventing open redirects. */
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string") return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("://")) return fallback;
  return trimmed;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): boolean {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Malformed identifiers are treated as "not found" rather than surfacing a database error. */
export function notFoundJson(message = "That record could not be found.") {
  return Response.json({ error: message }, { status: 404 });
}
