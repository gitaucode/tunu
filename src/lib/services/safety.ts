import { NextResponse } from "next/server";
import { z } from "zod";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { rejectRestrictedAccount } from "@/lib/request-security";
import { SAFETY_REASONS } from "@/lib/safety-reasons";
const REPORT_CATEGORIES = new Set<string>(SAFETY_REASONS.map(reason => reason.id));
const safetySchema = z.object({
  targetUserId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  action: z.enum(["block", "report", "unmatch"]),
  category: z.string().optional(), details: z.string().trim().max(1000).optional(),
  conversationId: z.string().min(1).max(128).nullable().optional(),
  requestId: z.string().uuid().optional(),
}).strict();
export async function safetyResult(env: CloudflareEnv, viewerId: string, memberId: string) {
  const state = await env.DB.prepare(`SELECT
    EXISTS(SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?) AS blocked,
    EXISTS(SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?) AS reverse_blocked,
    EXISTS(SELECT 1 FROM reports WHERE reporter_id = ? AND reported_user_id = ?) AS reported`)
    .bind(viewerId, memberId, memberId, viewerId, viewerId, memberId).first<{ blocked: number; reverse_blocked: number; reported: number }>();
  return NextResponse.json({ ok: true, memberId, blocked: Boolean(state?.blocked), reported: Boolean(state?.reported), unavailable: Boolean(state?.blocked || state?.reverse_blocked || state?.reported) });
}
export async function performSafetyAction(env: CloudflareEnv, viewerId: string, input: unknown) {
  const parsed = safetySchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Invalid safety action. Choose a reason and keep details within 1,000 characters." }, { status: 400 });
  const body = parsed.data;
  const account = await env.DB.prepare("SELECT id FROM users WHERE id = ? LIMIT 1").bind(viewerId).first();
  if (!account) return NextResponse.json({ error: "This account is not active." }, { status: 403 });
  const restricted = await rejectRestrictedAccount(env.DB, viewerId);
  if (restricted) return restricted;
  const targetUserId = String(body.targetUserId || "");
  const action = body.action;

  if (!targetUserId || targetUserId === viewerId || !action) {
    return NextResponse.json({ error: "Invalid safety action." }, { status: 400 });
  }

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
      `).bind(body.conversationId, viewerId, viewerId).first<{ id: string }>();
      conversationId = conversation?.id || null;
    }

    const reportId = body.requestId ? `native-report-${viewerId}-${body.requestId}` : crypto.randomUUID();
    await env.DB.prepare(`
      INSERT OR IGNORE INTO reports (id, reporter_id, reported_user_id, conversation_id, category, details, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)
    `).bind(reportId, viewerId, targetUserId, conversationId, category, details || null, now, now).run();

    const saved = await env.DB.prepare("SELECT reported_user_id, category, details, conversation_id FROM reports WHERE id = ? AND reporter_id = ?").bind(reportId, viewerId).first<{ reported_user_id: string; category: string; details: string | null; conversation_id: string | null }>();
    if (!saved || saved.reported_user_id !== targetUserId || saved.category !== category || (saved.details || "") !== details || saved.conversation_id !== conversationId) return NextResponse.json({ error: "This report was already submitted with different details. Start a new report." }, { status: 409 });
    return safetyResult(env, viewerId, targetUserId);
  }

  if (action === "unmatch") {
    const result = await env.DB.prepare(`
      UPDATE matches
      SET unmatched_at = ?
      WHERE unmatched_at IS NULL
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
    `).bind(now, viewerId, targetUserId, targetUserId, viewerId).run();

    if (!result.meta.changes) {
      return NextResponse.json({ error: "There is no active match to remove." }, { status: 404 });
    }

    await env.DB.prepare(`
      UPDATE photo_access SET revoked_at = ?
      WHERE revoked_at IS NULL
        AND ((owner_user_id = ? AND viewer_user_id = ?) OR (owner_user_id = ? AND viewer_user_id = ?))
    `).bind(now, viewerId, targetUserId, targetUserId, viewerId).run();

    return safetyResult(env, viewerId, targetUserId);
  }

  if (action === "block") {
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)")
        .bind(viewerId, targetUserId, now),
      env.DB.prepare(`
        UPDATE matches
        SET unmatched_at = COALESCE(unmatched_at, ?)
        WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
      `).bind(now, viewerId, targetUserId, targetUserId, viewerId),
      env.DB.prepare(`
        UPDATE photo_access SET revoked_at = ?
        WHERE revoked_at IS NULL
          AND ((owner_user_id = ? AND viewer_user_id = ?) OR (owner_user_id = ? AND viewer_user_id = ?))
      `).bind(now, viewerId, targetUserId, targetUserId, viewerId),
    ]);
    return safetyResult(env, viewerId, targetUserId);
  }

  return NextResponse.json({ error: "Unsupported safety action." }, { status: 400 });
}
