import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const plusStatus = await getTunuPlusStatus(env, session.user.id);
  if (!plusStatus.active) {
    return NextResponse.json({ error: "TUNU+ is required to replay passed profiles.", plusRequired: true }, { status: 403 });
  }

  const [realPasses, seededPasses] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM passes p
      WHERE p.sender_id = ?
        AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.sender_id = ? AND l.recipient_id = p.recipient_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.recipient_id)
             OR (b.blocker_id = p.recipient_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = p.recipient_id)
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM seeded_profile_actions spa
      WHERE spa.viewer_user_id = ? AND spa.action = 'pass'
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = spa.seeded_user_id)
             OR (b.blocker_id = spa.seeded_user_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = spa.seeded_user_id)
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
  ]);

  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM passes
      WHERE sender_id = ?
        AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.sender_id = ? AND l.recipient_id = passes.recipient_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = passes.recipient_id)
             OR (b.blocker_id = passes.recipient_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = passes.recipient_id)
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id),
    env.DB.prepare(`
      DELETE FROM seeded_profile_actions
      WHERE viewer_user_id = ? AND action = 'pass'
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = seeded_profile_actions.seeded_user_id)
             OR (b.blocker_id = seeded_profile_actions.seeded_user_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = seeded_profile_actions.seeded_user_id)
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id),
  ]);

  return NextResponse.json({ ok: true, restored: Number(realPasses?.count || 0) + Number(seededPasses?.count || 0) });
}
