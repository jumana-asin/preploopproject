import { eq } from "drizzle-orm";
import { db } from "@/db";
import { authSessions, users } from "@/db/schema";
import { consumePasswordReset, hashPassword } from "@/lib/auth";
import { fail, passwordProblem, readJson, text, ValidationError } from "@/lib/validate";

export async function POST(request: Request) {
  try {
    const body = await readJson<{ token?: string; password?: string; confirmPassword?: string }>(request);
    const token = text(body.token, 200);
    const password = typeof body.password === "string" ? body.password : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

    const fields: Record<string, string> = {};
    if (!token) fields.token = "The reset link is missing its token.";
    const pwProblem = passwordProblem(password);
    if (pwProblem) fields.password = pwProblem;
    if (password !== confirmPassword) fields.confirmPassword = "Passwords do not match.";
    if (Object.keys(fields).length) return fail("Please correct the highlighted fields.", fields, 422);

    const result = await consumePasswordReset(token);
    if (!result.ok) return fail(result.error, { token: result.error }, 400);

    await db.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, result.userId));
    // Invalidate every existing session for this account after a password reset.
    await db.delete(authSessions).where(eq(authSessions.userId, result.userId));

    return Response.json({ ok: true, message: "Your password has been updated. You can sign in now." });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[reset-password] unexpected:", error);
    return fail("We could not reset your password. Please request a new link.", {}, 500);
  }
}
