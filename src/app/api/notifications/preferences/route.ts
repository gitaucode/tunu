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

  const body = await request.json().catch(() => ({})) as {
    matches?: boolean;
    messages?: boolean;
    likes?: boolean;
    introductions?: boolean;
    emailActivity?: boolean;
  };
  if ([body.matches, body.messages, body.likes, body.introductions, body.emailActivity].some((value) => typeof value !== "boolean")) {
    return NextResponse.json({ error: "Invalid notification preferences." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const now = Math.floor(Date.now() / 1000);
  try {
    await env.DB.prepare(`
      INSERT INTO user_settings
        (user_id, push_matches, push_messages, push_likes, push_introductions, email_activity, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        push_matches = excluded.push_matches,
        push_messages = excluded.push_messages,
        push_likes = excluded.push_likes,
        push_introductions = excluded.push_introductions,
        email_activity = excluded.email_activity,
        updated_at = excluded.updated_at
    `).bind(
      session.user.id,
      body.matches ? 1 : 0,
      body.messages ? 1 : 0,
      body.likes ? 1 : 0,
      body.introductions ? 1 : 0,
      body.emailActivity ? 1 : 0,
      now,
    ).run();
  } catch (error) {
    console.error("TUNU notification preference update failed", error);
    return NextResponse.json({ error: "Notification storage is not ready yet." }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
