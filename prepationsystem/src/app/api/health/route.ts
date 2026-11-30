import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeed, seedHealth } from "@/db/seed";
import { aiStatus } from "@/lib/ai";

export const dynamic = "force-dynamic";

/**
 * Health probe used by the platform and by operators.
 * Never returns secrets — only whether a provider is configured.
 */
export async function GET() {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
  } catch (error) {
    console.error("[health] database unavailable:", error);
    return Response.json(
      { ok: false, database: "unavailable", error: "Database connection failed" },
      { status: 500 },
    );
  }

  await ensureSeed();
  const ai = aiStatus();
  const seed = seedHealth();

  return Response.json({
    ok: true,
    database: "connected",
    seed: { applied: seed.attempted && !seed.error, error: seed.error },
    ai: { configured: ai.configured, provider: ai.provider, model: ai.model, mode: ai.mode },
    latencyMs: Date.now() - started,
    time: new Date().toISOString(),
  });
}
