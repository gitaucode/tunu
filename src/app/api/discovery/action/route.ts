import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function POST(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { targetUserId?: string; action?: "like" | "pass" };
  const targetUserId = String(body.targetUserId || "");
  const action = body.action;

  if (!targetUserId || targetUserId === session.user.id || !["like", "pass"].includes(String(action))) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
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
  `).bind(targetUserId, session.user.id, session.user.id).first();

  if (!target) return NextResponse.json({ error: "This profile is no longer available." }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);

  if (action === "pass") {
    await env.DB.prepare(`
      INSERT OR IGNORE INTO passes (sender_id, recipient_id, created_at)
      VALUES (?, ?, ?)
    `).bind(session.user.id, targetUserId, now).run();
    return NextResponse.json({ ok: true, matched: false });
  }

  await env.DB.prepare(`
    INSERT OR IGNORE INTO likes (sender_id, recipient_id, created_at)
    VALUES (?, ?, ?)
  `).bind(session.user.id, targetUserId, now).run();

  const reciprocal = await env.DB.prepare(`
    SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1
  `).bind(targetUserId, session.user.id).first();

  if (!reciprocal) return NextResponse.json({ ok: true, matched: false });

  const userA = session.user.id < targetUserId ? session.user.id : targetUserId;
  const userB = session.user.id < targetUserId ? targetUserId : session.user.id;
  const existing = await env.DB.prepare(`
    SELECT id FROM matches WHERE user_a_id = ? AND user_b_id = ? AND unmatched_at IS NULL LIMIT 1
  `).bind(userA, userB).first<{ id: string }>();

  let matchId = existing?.id;
  let createdNewMatch = false;
  if (!matchId) {
    matchId = crypto.randomUUID();
    await env.DB.prepare(`
      INSERT OR IGNORE INTO matches (id, user_a_id, user_b_id, created_at)
      VALUES (?, ?, ?, ?)
    `).bind(matchId, userA, userB, now).run();

    const resolved = await env.DB.prepare(`
      SELECT id FROM matches WHERE user_a_id = ? AND user_b_id = ? AND unmatched_at IS NULL LIMIT 1
    `).bind(userA, userB).first<{ id: string }>();
    matchId = resolved?.id || matchId;
    createdNewMatch = true;
  }

  const conversation = await env.DB.prepare("SELECT id FROM conversations WHERE match_id = ? LIMIT 1")
    .bind(matchId)
    .first<{ id: string }>();
  const conversationId = conversation?.id || crypto.randomUUID();

  if (!conversation) {
    await env.DB.prepare(`
      INSERT OR IGNORE INTO conversations (id, match_id, created_at)
      VALUES (?, ?, ?)
    `).bind(conversationId, matchId, now).run();
  }

  if (createdNewMatch) {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO notifications (id, user_id, type, payload_json, created_at)
        VALUES (?, ?, 'match', ?, ?)
      `).bind(crypto.randomUUID(), session.user.id, JSON.stringify({ matchId, conversationId, otherUserId: targetUserId }), now),
      env.DB.prepare(`
        INSERT INTO notifications (id, user_id, type, payload_json, created_at)
        VALUES (?, ?, 'match', ?, ?)
      `).bind(crypto.randomUUID(), targetUserId, JSON.stringify({ matchId, conversationId, otherUserId: session.user.id }), now),
    ]);
  }

  return NextResponse.json({ ok: true, matched: true, matchId, conversationId });
}
