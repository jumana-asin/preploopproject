import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, requireApiUser, unauthorized, verifyPassword } from "@/lib/auth";

export async function PATCH(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  let body: { name?: string; targetRole?: string; experienceLevel?: string; weeklyGoal?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim().length >= 2) values.name = body.name.trim();
  if (typeof body.targetRole === "string" && body.targetRole.trim()) values.targetRole = body.targetRole.trim();
  if (typeof body.experienceLevel === "string" && body.experienceLevel.trim()) {
    values.experienceLevel = body.experienceLevel.trim();
  }
  if (typeof body.weeklyGoal === "number") {
    values.weeklyGoal = Math.min(14, Math.max(1, Math.round(body.weeklyGoal)));
  }
  if (!Object.keys(values).length) {
    return Response.json({ error: "Nothing to update." }, { status: 400 });
  }

  const updated = await db.update(users).set(values).where(eq(users.id, user.id)).returning();
  const next = updated[0];
  return Response.json({
    user: {
      id: next.id,
      name: next.name,
      email: next.email,
      targetRole: next.targetRole,
      experienceLevel: next.experienceLevel,
      weeklyGoal: next.weeklyGoal,
    },
  });
}

export async function PUT(request: Request) {
  const user = await requireApiUser();
  if (!user) return unauthorized();

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const currentPassword = body.currentPassword ?? "";
  const newPassword = body.newPassword ?? "";
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return Response.json({ error: "Your current password is incorrect." }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return Response.json({ error: "New password must be at least 8 characters." }, { status: 400 });
  }

  await db.update(users).set({ passwordHash: hashPassword(newPassword) }).where(eq(users.id, user.id));
  return Response.json({ ok: true });
}
