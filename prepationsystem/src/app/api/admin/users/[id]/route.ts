import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { apiAdminGuard } from "@/lib/auth";
import { ValidationError, fail, isUuid, notFoundJson, readJson, text } from "@/lib/validate";


type Params = { params: Promise<{ id: string }> };


export async function PATCH(request: Request, { params }: Params) {
  const guard = await apiAdminGuard();
  if ("response" in guard) return guard.response;
  const admin = guard.user;
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  try {
    const body = await readJson<{ role?: string; targetRole?: string; experienceLevel?: string; name?: string }>(request);
    const values: Record<string, unknown> = {};

    if (typeof body.role === "string") {
      if (!["user", "admin"].includes(body.role)) return fail("Role must be 'user' or 'admin'.", {}, 422);
      if (id === admin.id && body.role !== "admin") {
        return fail("You cannot remove your own admin access.", {}, 400);
      }
      values.role = body.role;
    }
    const name = text(body.name, 120);
    if (name.length >= 2) values.name = name;
    const targetRole = text(body.targetRole, 120);
    if (targetRole) values.targetRole = targetRole;
    const experienceLevel = text(body.experienceLevel, 60);
    if (experienceLevel) values.experienceLevel = experienceLevel;

    if (!Object.keys(values).length) return fail("Nothing to update.", {}, 400);

    const updated = await db.update(users).set(values).where(eq(users.id, id)).returning();
    if (!updated[0]) return fail("User not found.", {}, 404);
    const { passwordHash: _passwordHash, ...safe } = updated[0];
    return Response.json({ user: safe });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.fields, error.status);
    console.error("[admin:users:update] unexpected:", error);
    return fail("Could not update that user.", {}, 500);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const guard = await apiAdminGuard();
  if ("response" in guard) return guard.response;
  const admin = guard.user;
  const { id } = await params;
  if (!isUuid(id)) return notFoundJson();

  if (id === admin.id) return fail("You cannot delete your own account from the admin panel.", {}, 400);

  const deleted = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  if (!deleted[0]) return fail("User not found.", {}, 404);
  return Response.json({ ok: true });
}
