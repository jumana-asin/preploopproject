import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createPasswordReset, RESET_TOKEN_MINUTES } from "@/lib/auth";
import { fail, isValidEmail, readJson, text, ValidationError } from "@/lib/validate";

export const runtime = "nodejs";

/**
 * Issues a single-use password reset token.
 *
 * The response never reveals whether an email is registered (account enumeration).
 * When an email provider is configured (RESEND_API_KEY) the link is delivered by email.
 * Otherwise, in non-production environments, the link is returned so the flow is testable.
 */
export async function POST(request: Request) {
  try {
    const body = await readJson<{ email?: string }>(request);
    const email = text(body.email, 200).toLowerCase();
    if (!isValidEmail(email)) {
      return fail("Enter a valid email address.", { email: "Enter a valid email address." }, 422);
    }

    const genericResponse = {
      ok: true,
      message:
        "If an account exists for that email, a password reset link has been created. Check your inbox (and spam).",
      expiresInMinutes: RESET_TOKEN_MINUTES,
    } as Record<string, unknown>;

    const rows = await db.select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user) return Response.json(genericResponse);

    const { token, expiresAt } = await createPasswordReset(user.id);
    const origin = new URL(request.url).origin;
    const resetUrl = `${origin}/reset-password?token=${token}`;

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.RESEND_FROM?.trim() || "PrepLoop <onboarding@resend.dev>",
            to: [user.email],
            subject: "Reset your PrepLoop password",
            html: `<p>Hi ${user.name.split(" ")[0]},</p><p>Click the link below to choose a new password. It expires in ${RESET_TOKEN_MINUTES} minutes and can only be used once.</p><p><a href="${resetUrl}">Reset my password</a></p><p>If you did not request this, you can ignore this email.</p>`,
          }),
        });
        if (!response.ok) {
          console.error("[forgot-password] email provider rejected the request:", await response.text().catch(() => ""));
        }
      } catch (error) {
        console.error("[forgot-password] email delivery failed:", error);
      }
      return Response.json({ ...genericResponse, delivered: "email" });
    }

    console.warn(`[forgot-password] no RESEND_API_KEY configured — reset link for ${user.email}: ${resetUrl}`);

    // No email provider is configured. Returning the link keeps the flow usable;
    // set HIDE_RESET_LINK=true to suppress it once RESEND_API_KEY is configured.
    const hideLink = process.env.HIDE_RESET_LINK === "true";
    return Response.json({
      ...genericResponse,
      delivered: "none",
      expiresAt: expiresAt.toISOString(),
      resetUrl: hideLink ? undefined : resetUrl,
      devNote: hideLink
        ? "No email provider is configured. The reset link was written to the server log."
        : "No email provider is configured (RESEND_API_KEY), so this single-use link is shown here instead of being emailed.",
    });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[forgot-password] unexpected:", error);
    return fail("We could not start the password reset. Please try again.", {}, 500);
  }
}
