import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  clientKey,
  createSession,
  verifyPassword,
  redirectAfterAuth,
} from "@/lib/auth";
import { ensureSeed, provisionNewUser } from "@/db/seed";
import { isValidEmail, safeNext } from "@/lib/validate";

type Credentials = { email: string; password: string; next: string };

function clean(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Reads credentials from either a JSON body (fetch-driven client) or a
 * urlencoded/multipart body (plain HTML form submission).
 *
 * Supporting the plain form is what makes the Sign In button work even when the
 * client JavaScript bundle has not hydrated: the browser posts the form to this
 * endpoint, we authenticate against the database and redirect to the dashboard.
 */
async function readCredentials(request: Request): Promise<{ credentials: Credentials; isForm: boolean }> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    return {
      isForm: true,
      credentials: {
        email: clean(form.get("email")),
        password: typeof form.get("password") === "string" ? (form.get("password") as string).slice(0, 200) : "",
        next: clean(form.get("next"), 300),
      },
    };
  }

  const body = (await request.json().catch(() => ({}))) as Partial<Credentials>;
  return {
    isForm: false,
    credentials: {
      email: clean(body.email),
      password: typeof body.password === "string" ? body.password.slice(0, 200) : "",
      next: clean(body.next, 300),
    },
  };
}

export async function POST(request: Request) {
  let isForm = false;
  try {
    await ensureSeed();
    const parsed = await readCredentials(request);
    isForm = parsed.isForm;
    const { email: rawEmail, password } = parsed.credentials;
    const email = rawEmail.toLowerCase();
    const destination = safeNext(parsed.credentials.next, "/dashboard");

    // Plain form submissions get redirects (so the browser navigates); fetch calls get JSON.
    const failure = (message: string, status: number, fields: Record<string, string> = {}) => {
      if (isForm) {
        const params = new URLSearchParams({ error: message });
        if (email) params.set("email", email);
        if (destination !== "/dashboard") params.set("next", destination);
        return redirectAfterAuth(`/login?${params.toString()}`);
      }
      return Response.json({ error: message, fields }, { status });
    };

    const fields: Record<string, string> = {};
    if (!email) fields.email = "Email is required.";
    else if (!isValidEmail(email)) fields.email = "Enter a valid email address.";
    if (!password) fields.password = "Password is required.";
    if (Object.keys(fields).length) {
      const message = fields.email ?? fields.password ?? "Please correct the highlighted fields.";
      return failure(message, 422, fields);
    }

    const key = `${clientKey(request)}:${email}`;
    const limit = checkLoginRateLimit(key);
    if (!limit.allowed) {
      return failure(
        `Too many sign-in attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minute(s).`,
        429,
      );
    }

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return failure("Incorrect email or password. Please try again.", 401);
    }

    clearLoginRateLimit(key);
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    // Repair missing starter content for accounts created before that existed.
    await provisionNewUser(user.id, user.targetRole).catch(() => undefined);

    await createSession(user.id, request.headers.get("user-agent"));

    if (isForm) {
      return redirectAfterAuth(destination);
    }
    return Response.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      redirectTo: destination,
    });
  } catch (error) {
    console.error("[login] unexpected:", error);
    if (isForm) {
      return redirectAfterAuth(
        `/login?error=${encodeURIComponent("We could not sign you in right now. Please try again.")}`,
      );
    }
    return Response.json(
      { error: "We could not sign you in right now. Please try again.", fields: {} },
      { status: 500 },
    );
  }
}
