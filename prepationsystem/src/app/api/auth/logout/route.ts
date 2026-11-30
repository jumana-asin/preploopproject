import { destroySession } from "@/lib/auth";

export async function POST() {
  try {
    await destroySession();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[logout] unexpected:", error);
    return Response.json({ ok: false, error: "Could not sign you out cleanly." }, { status: 500 });
  }
}
