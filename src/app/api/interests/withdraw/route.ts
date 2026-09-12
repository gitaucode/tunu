import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { targetUserId?: string };
  const targetUserId = String(body.targetUserId || "");
  if (!targetUserId || targetUserId === session.user.id) {
    return NextResponse.json({ error: "Invalid interest." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const userA = session.user.id < targetUserId ? session.user.id : targetUserId;
  const userB = session.user.id < targetUserId ? targetUserId : session.user.id;
  const match = await env.DB.prepare(`
    SELECT id
    FROM matches
    WHERE user_a_id = ? AND user_b_id = ? AND unmatched_at IS NULL
    LIMIT 1
  `).bind(userA, userB).first<{ id: string }>();

  if (match) {
    return NextResponse.json({ error: "You are already matched. Unmatch from Matches instead." }, { status: 409 });
  }

  const interest = await env.DB.prepare(`
    SELECT 1
    FROM likes
    WHERE sender_id = ? AND recipient_id = ?
    LIMIT 1
  `).bind(session.user.id, targetUserId).first();

  if (!interest) {
    return NextResponse.json({ error: "This interest is no longer pending." }, { status: 404 });
  }

  await env.DB.batch([
    env.DB.prepare("DELETE FROM introductions WHERE sender_id = ? AND recipient_id = ?")
      .bind(session.user.id, targetUserId),
    env.DB.prepare("DELETE FROM likes WHERE sender_id = ? AND recipient_id = ?")
      .bind(session.user.id, targetUserId),
  ]);

  return NextResponse.json({ ok: true });
}
