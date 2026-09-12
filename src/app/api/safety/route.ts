import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const REPORT_CATEGORIES = new Set([
  "harassment",
  "fake_profile",
  "spam",
  "inappropriate_content",
  "safety_concern",
  "other",
]);

type SafetyBody = {
  targetUserId?: string;
  action?: "block" | "report" | "unmatch";
  category?: string;
  details?: string;
  conversationId?: string | null;
};

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as SafetyBody;
  const targetUserId = String(body.targetUserId || "");
  const action = body.action;

  if (!targetUserId || targetUserId === session.user.id || !action) {
    return NextResponse.json({ error: "Invalid safety action." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ? LIMIT 1")
    .bind(targetUserId)
    .first();
  if (!target) return NextResponse.json({ error: "Member not found." }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);

  if (action === "report") {
    const category = String(body.category || "");
    const details = String(body.details || "").trim();
    if (!REPORT_CATEGORIES.has(category)) {
      return NextResponse.json({ error: "Choose a report reason." }, { status: 400 });
    }
    if (details.length > 1000) {
      return NextResponse.json({ error: "Report details must be under 1000 characters." }, { status: 400 });
    }

    let conversationId: string | null = null;
    if (body.conversationId) {
      const conversation = await env.DB.prepare(`
        SELECT c.id
        FROM conversations c
        JOIN matches m ON m.id = c.match_id
        WHERE c.id = ? AND (m.user_a_id = ? OR m.user_b_id = ?)
        LIMIT 1
      `).bind(body.conversationId, session.user.id, session.user.id).first<{ id: string }>();
      conversationId = conversation?.id || null;
    }

    await env.DB.prepare(`
      INSERT INTO reports (id, reporter_id, reported_user_id, conversation_id, category, details, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)
    `).bind(crypto.randomUUID(), session.user.id, targetUserId, conversationId, category, details || null, now, now).run();

    return NextResponse.json({ ok: true });
  }

  if (action === "unmatch") {
    const result = await env.DB.prepare(`
      UPDATE matches
      SET unmatched_at = ?
      WHERE unmatched_at IS NULL
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
    `).bind(now, session.user.id, targetUserId, targetUserId, session.user.id).run();

    if (!result.meta.changes) {
      return NextResponse.json({ error: "There is no active match to remove." }, { status: 404 });
    }

    await env.DB.prepare(`
      UPDATE photo_access SET revoked_at = ?
      WHERE revoked_at IS NULL
        AND ((owner_user_id = ? AND viewer_user_id = ?) OR (owner_user_id = ? AND viewer_user_id = ?))
    `).bind(now, session.user.id, targetUserId, targetUserId, session.user.id).run();

    return NextResponse.json({ ok: true });
  }

  if (action === "block") {
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)")
        .bind(session.user.id, targetUserId, now),
      env.DB.prepare(`
        UPDATE matches
        SET unmatched_at = COALESCE(unmatched_at, ?)
        WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
      `).bind(now, session.user.id, targetUserId, targetUserId, session.user.id),
      env.DB.prepare(`
        UPDATE photo_access SET revoked_at = ?
        WHERE revoked_at IS NULL
          AND ((owner_user_id = ? AND viewer_user_id = ?) OR (owner_user_id = ? AND viewer_user_id = ?))
      `).bind(now, session.user.id, targetUserId, targetUserId, session.user.id),
    ]);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported safety action." }, { status: 400 });
}
