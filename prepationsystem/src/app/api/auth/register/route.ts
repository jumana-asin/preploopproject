import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword, redirectAfterAuth } from "@/lib/auth";
import { ensureSeed, provisionNewUser } from "@/db/seed";
import { isValidEmail, passwordProblem, safeNext } from "@/lib/validate";

type Fields = { name: string; email: string; password: string; targetRole: string; experienceLevel: string; next: string };

function clean(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Reads the signup payload from JSON (fetch) or a plain HTML form post.
 * The form-post branch keeps the Sign Up button functional even if the client
 * bundle never hydrates.
 */
async function readPayload(request: Request): Promise<{ fields: Fields; isForm: boolean }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    return {
      isForm: true,
      fields: {
        name: clean(form.get("name"), 120),
        email: clean(form.get("email")).toLowerCase(),
        password: typeof form.get("password") === "string" ? (form.get("password") as string).slice(0, 200) : "",
        targetRole: clean(form.get("targetRole"), 120) || "Software Engineer",
        experienceLevel: clean(form.get("experienceLevel"), 60) || "Entry level",
        next: clean(form.get("next"), 300),
      },
    };
  }
  const body = (await request.json().catch(() => ({}))) as Partial<Fields>;
  return {
    isForm: false,
    fields: {
      name: clean(body.name, 120),
      email: clean(body.email).toLowerCase(),
      password: typeof body.password === "string" ? body.password.slice(0, 200) : "",
      targetRole: clean(body.targetRole, 120) || "Software Engineer",
      experienceLevel: clean(body.experienceLevel, 60) || "Entry level",
      next: clean(body.next, 300),
    },
  };
}

export async function POST(request: Request) {
  let isForm = false;
  let emailForRetry = "";
  try {
    await ensureSeed();
    const parsed = await readPayload(request);
    isForm = parsed.isForm;
    const { name, email, password, targetRole, experienceLevel } = parsed.fields;
    emailForRetry = email;
    const destination = safeNext(parsed.fields.next, "/dashboard");

    const failure = (message: string, status: number, fields: Record<string, string> = {}) => {
      if (isForm) {
        const params = new URLSearchParams({ error: message });
        if (email) params.set("email", email);
        if (destination !== "/dashboard") params.set("next", destination);
        return redirectAfterAuth(`/register?${params.toString()}`);
      }
      return Response.json({ error: message, fields }, { status });
    };

    const fieldErrors: Record<string, string> = {};
    if (name.length < 2) fieldErrors.name = "Enter your full name (at least 2 characters).";
    if (!isValidEmail(email)) fieldErrors.email = "Enter a valid email address, e.g. you@example.com.";
    const pwProblem = passwordProblem(password);
    if (pwProblem) fieldErrors.password = pwProblem;
    if (Object.keys(fieldErrors).length) {
      return failure("Please correct the highlighted fields.", 422, fieldErrors);
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length) {
      return failure("An account with this email already exists. Try signing in instead.", 409, {
        email: "This email is already registered.",
      });
    }

    const inserted = await db
      .insert(users)
      .values({
        name,
        email,
        passwordHash: hashPassword(password),
        targetRole,
        experienceLevel,
        onboardedAt: new Date(),
        lastLoginAt: new Date(),
      })
      .onConflictDoNothing({ target: users.email })
      .returning();

    const user = inserted[0];
    if (!user) {
      return failure("An account with this email already exists. Try signing in instead.", 409, {
        email: "This email is already registered.",
      });
    }

    // Give the new workspace starter questions so it is never an empty shell.
    await provisionNewUser(user.id, targetRole).catch((error) => {
      console.error("[register] starter content failed:", error);
    });

    await createSession(user.id, request.headers.get("user-agent"));

    if (isForm) {
      return redirectAfterAuth(destination);
    }
    return Response.json(
      { user: { id: user.id, name: user.name, email: user.email, role: user.role }, redirectTo: destination },
      { status: 201 },
    );
  } catch (error) {
    console.error("[register] unexpected:", error);
    if (isForm) {
      const params = new URLSearchParams({ error: "We could not create your account. Please try again." });
      if (emailForRetry) params.set("email", emailForRetry);
      return redirectAfterAuth(`/register?${params.toString()}`);
    }
    return Response.json(
      { error: "We could not create your account. Please try again.", fields: {} },
      { status: 500 },
    );
  }
}
