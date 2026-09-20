import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

async function getSessionAndEnv(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return { response: restricted } as const;

  return { session, env } as const;
}

export async function GET(request: Request) {
  const result = await getSessionAndEnv(request);
  if ("response" in result) return result.response;

  const { session, env } = result;
  const targetUserId = new URL(request.url).searchParams.get("targetUserId") || "";
  if (!targetUserId || targetUserId === session.user.id) {
    return NextResponse.json({ error: "Invalid favorite request." }, { status: 400 });
  }

  const favorite = await env.DB.prepare(`
    SELECT 1
    FROM profile_favorites
    WHERE viewer_user_id = ? AND target_user_id = ?
    LIMIT 1
  `).bind(session.user.id, targetUserId).first();

  return NextResponse.json({ favorited: Boolean(favorite) });
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const result = await getSessionAndEnv(request);
  if ("response" in result) return result.response;

  const { session, env } = result;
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
      AND (
        COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
        OR NOT EXISTS (
          SELECT 1 FROM tunu_plus_entitlements tpe
          WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
        )
        OR EXISTS (
          SELECT 1 FROM likes incognito_like
          WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = ?
        )
      )
    LIMIT 1
  `).bind(targetUserId, session.user.id, session.user.id, session.user.id).first<{ user_id: string }>();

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
