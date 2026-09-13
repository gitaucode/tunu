import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { all?: boolean; ids?: string[] };
  const env = await getCloudflareEnv();
  const now = Math.floor(Date.now() / 1000);

  if (body.all) {
    await env.DB.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
      .bind(now, session.user.id)
      .run();
    return NextResponse.json({ ok: true });
  }

  const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === "string" && id.length > 0).slice(0, 100) : [];
  if (!ids.length) return NextResponse.json({ error: "Choose notifications to mark as read." }, { status: 400 });

  const statements = ids.map((id) => env.DB.prepare(
    "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
  ).bind(now, id, session.user.id));
  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
