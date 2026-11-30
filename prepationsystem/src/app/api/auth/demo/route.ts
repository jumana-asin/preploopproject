import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { DEMO_EMAIL, ensureSeed } from "@/db/seed";

export async function POST(request: Request) {
  try {
    await ensureSeed();
    const rows = await db.select().from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);
    const user = rows[0];
    if (!user) {
      return Response.json(
        { error: "The demo workspace is not available yet. Please use the sign-up form instead." },
        { status: 503 },
      );
    }
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await createSession(user.id, request.headers.get("user-agent"));
    return Response.json({ ok: true, email: user.email });
  } catch (error) {
    console.error("[demo-login] unexpected:", error);
    return Response.json({ error: "Could not open the demo workspace." }, { status: 500 });
  }
}
