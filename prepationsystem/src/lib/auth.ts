import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, passwordResetTokens, users, type User } from "@/db/schema";
import { DEV_BYPASS_EMAIL, isDevAuthBypassEnabled } from "@/lib/dev-auth-bypass";

export const SESSION_COOKIE = "preploop_session";
const SESSION_DAYS = 30;
export const RESET_TOKEN_MINUTES = 30;

/**
 * Decides whether the session cookie may be marked `Secure`.
 *
 * This must follow the protocol the browser actually used, not NODE_ENV.
 * Marking a cookie `Secure` on a plain-HTTP origin (e.g. `next start` on
 * http://localhost:3000) makes browsers silently discard it: the login request
 * returns 200 but no session is stored, so the dashboard redirects straight back
 * to /login and the user appears "stuck on the login page".
 */
async function shouldUseSecureCookie(): Promise<boolean> {
  const override = process.env.SESSION_COOKIE_SECURE;
  if (override === "true") return true;
  if (override === "false") return false;

  try {
    const headerList = await headers();
    const forwardedProto = headerList.get("x-forwarded-proto");
    if (forwardedProto) return forwardedProto.split(",")[0]?.trim() === "https";
    const origin = headerList.get("origin") ?? headerList.get("referer") ?? "";
    if (origin.startsWith("https://")) return true;
    if (origin.startsWith("http://")) return false;

    // Reverse proxies commonly strip proto/origin. A non-loopback Host means a
    // public deployment, which is HTTPS in practice (the Arena preview runs at
    // https://<sandbox>.e2b.app); local `next start`/`next dev` stays on
    // localhost, where marking the cookie Secure would silently break it.
    // Prefer the proxy-provided host: behind a reverse proxy `Host` is the
    // internal address (127.0.0.1:3000) while `X-Forwarded-Host` is the public
    // origin the browser actually used.
    const host = (headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "").toLowerCase();
    const isLoopback =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");
    if (!host) return false;
    return !isLoopback;
  } catch {
    return false;
  }
}

/**
 * Cookie attributes for the session.
 *
 * `SameSite=None; Secure` is required when the app is embedded cross-site —
 * the Arena preview loads it in an iframe from a different origin, and a
 * `SameSite=Lax` cookie is never sent from inside that frame. The server then
 * sees no session and every protected route bounces back to /login even though
 * login itself succeeded.
 *
 * `SameSite=None` is only legal alongside `Secure` (HTTPS), so plain-HTTP
 * local development keeps `Lax`.
 */
async function sessionCookieOptions(expiresAt?: Date) {
  const secure = await shouldUseSecureCookie();
  return {
    httpOnly: true,
    sameSite: (secure ? "none" : "lax") as "none" | "lax",
    path: "/",
    secure,
    ...(expiresAt ? { expires: expiresAt } : { maxAge: 0 }),
  };
}

async function cookieOptions(expiresAt: Date) {
  return sessionCookieOptions(expiresAt);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const known = Buffer.from(hash, "hex");
  if (candidate.length !== known.length) return false;
  return timingSafeEqual(candidate, known);
}

export async function createSession(userId: string, userAgent?: string | null): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  // Opportunistic cleanup of expired rows so the table cannot grow forever.
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date())).catch(() => undefined);
  await db.insert(authSessions).values({ token, userId, expiresAt, userAgent: userAgent?.slice(0, 300) ?? null });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, await cookieOptions(expiresAt));
  return token;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(authSessions).where(eq(authSessions.token, token)).catch(() => undefined);
  }
  // Clear with the SAME attributes used when setting, otherwise a cookie created
  // with `SameSite=None` is not overwritten and a stale session can survive.
  jar.delete(SESSION_COOKIE);
  jar.set(SESSION_COOKIE, "", await sessionCookieOptions());
}

// ---------------------------------------------------------------------------
// OPEN ACCESS MODE (see src/lib/dev-auth-bypass.ts)
// Visitors without a session are served as the built-in workspace account.
// Set REQUIRE_LOGIN=true to restore the login page.
// ---------------------------------------------------------------------------
let devBypassWarned = false;
async function resolveDevBypassUser(): Promise<User | null> {
  if (!isDevAuthBypassEnabled()) return null;
  const rows = await db.select().from(users).where(eq(users.email, DEV_BYPASS_EMAIL)).limit(1);
  const user = rows[0];
  if (!user) return null;
  if (!devBypassWarned) {
    devBypassWarned = true;
    console.warn(
      `[OPEN ACCESS] Login page disabled — visitors without a session run as ${user.email}. ` +
        "Set REQUIRE_LOGIN=true to restore sign-in.",
    );
  }
  return user;
}

export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  // OPEN ACCESS: no cookie at all -> serve the workspace account.
  if (!token) return resolveDevBypassUser();

  const rows = await db
    .select({ user: users, expiresAt: authSessions.expiresAt })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .where(eq(authSessions.token, token))
    .limit(1);

  const row = rows[0];
  if (!row) {
    // Cookie points at a session that no longer exists — clear it so the
    // browser does not keep sending a dead token on every request.
    try {
      jar.delete(SESSION_COOKIE);
    } catch {
      /* read-only cookie store (server component render) — ignore */
    }
    // OPEN ACCESS: stale cookie -> still serve the workspace account.
    return resolveDevBypassUser();
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(authSessions).where(eq(authSessions.token, token)).catch(() => undefined);
    try {
      jar.delete(SESSION_COOKIE);
    } catch {
      /* ignore */
    }
    return null;
  }
  return row.user;
}

export async function requireUser(nextPath?: string): Promise<User> {
  // Read the cookie BEFORE getCurrentUser(): that helper attempts to clear an
  // invalid cookie, and cookie mutation throws during a Server Component render
  // (it is swallowed there), so the value must be captured up front.
  const jar = await cookies();
  const hadSessionCookie = Boolean(jar.get(SESSION_COOKIE)?.value);

  const user = await getCurrentUser();
  if (!user) {
    const target = nextPath ?? "/dashboard";
    const destination = `/login?next=${encodeURIComponent(target)}`;
    // A cookie was sent but no live session backs it: it expired, was revoked by
    // a password reset, or was deleted. Say so explicitly instead of silently
    // dropping the user on the sign-in page with no explanation — which reads
    // exactly like "the browser could not persist this session".
    redirect(hadSessionCookie ? `${destination}&error=session-expired` : destination);
  }
  return user;
}

export async function requireAdmin(nextPath?: string): Promise<User> {
  const user = await requireUser(nextPath);
  if (user.role !== "admin") redirect("/dashboard?error=admin-only");
  return user;
}

export async function requireApiUser(): Promise<User | null> {
  return getCurrentUser();
}

export async function requireApiAdmin(): Promise<User | null> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

export function unauthorized(message = "You need to sign in to do that.") {
  return Response.json({ error: message }, { status: 401 });
}

export function forbidden(message = "You do not have permission to do that.") {
  return Response.json({ error: message }, { status: 403 });
}

/* --------------------------- password resets --------------------------- */

export function generateResetToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPasswordReset(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const { token, tokenHash } = generateResetToken();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);
  await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
  await db.insert(passwordResetTokens).values({ userId, tokenHash, expiresAt });
  return { token, expiresAt };
}

export async function consumePasswordReset(
  rawToken: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const tokenHash = hashToken(rawToken);
  const rows = await db
    .select()
    .from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.tokenHash, tokenHash), gt(passwordResetTokens.expiresAt, new Date())))
    .limit(1);
  const record = rows[0];
  if (!record) return { ok: false, error: "This reset link is invalid or has expired." };
  if (record.usedAt) return { ok: false, error: "This reset link has already been used." };

  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(eq(passwordResetTokens.id, record.id));
  return { ok: true, userId: record.userId };
}

/* ------------------------- login rate limiting ------------------------- */

const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const record = attempts.get(key);
  if (!record || now - record.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  record.count += 1;
  if (record.count > MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((record.first + WINDOW_MS - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clearLoginRateLimit(key: string): void {
  attempts.delete(key);
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim();
}

/** Combined API guard: returns either the admin user or a ready-made error Response. */
export async function apiAdminGuard(): Promise<{ user: User } | { response: Response }> {
  const user = await getCurrentUser();
  if (!user) return { response: unauthorized() };
  if (user.role !== "admin") return { response: forbidden("Admin access is required.") };
  return { user };
}

/**
 * 303 redirect using a RELATIVE Location header.
 *
 * `NextResponse.redirect()` requires an absolute URL and derives it from
 * `request.url`, which behind a reverse proxy or in a container can be an
 * internal host (e.g. `http://localhost:3000`) that the browser cannot reach.
 * A relative Location is resolved against the URL the browser is already on and
 * is therefore always correct. Works for form-based (no-JS) submissions.
 */
export function redirectAfterAuth(path: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: path.startsWith("/") ? path : `/${path}` },
  });
}
