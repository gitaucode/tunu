import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const body = await request.json().catch(() => ({})) as {
    targetUserId?: string;
    favorite?: boolean;
  };
  const targetUserId = String(body.targetUserId || "");
  const favorite = body.favorite === true;

  if (!targetUserId || targetUserId === session.user.id || typeof body.favorite !== "boolean") {
    return NextResponse.json({ error: "Invalid favorite request." }, { status: 400 });
  }

  const target = await env.DB.prepare(`
    SELECT p.user_id
    FROM profiles p
    JOIN users u ON u.id = p.user_id
    WHERE p.user_id = ?
      AND p.profile_completed_at IS NOT NULL
      AND p.is_discoverable = 1
      AND u.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
           OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
      )
    LIMIT 1
  `).bind(targetUserId, session.user.id, session.user.id).first<{ user_id: string }>();

  if (!target) return NextResponse.json({ error: "This profile is no longer available." }, { status: 404 });

  if (favorite) {
    await env.DB.prepare(`
      INSERT INTO profile_favorites (viewer_user_id, target_user_id, created_at)
      VALUES (?, ?, unixepoch())
      ON CONFLICT(viewer_user_id, target_user_id)
      DO UPDATE SET created_at = excluded.created_at
    `).bind(session.user.id, targetUserId).run();
  } else {
    await env.DB.prepare(`
      DELETE FROM profile_favorites
      WHERE viewer_user_id = ? AND target_user_id = ?
    `).bind(session.user.id, targetUserId).run();
  }

  return NextResponse.json({ ok: true, favorited: favorite });
}
