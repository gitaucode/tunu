import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAppSettings } from "@/lib/app-settings";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { getProductSettings } from "@/lib/product-settings";
import { INTRODUCTION_TEMPLATE_KEYS, introductionMessage, type IntroductionTemplateKey, type LikedDetail } from "@/lib/introductions";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import { tryCreateNotification } from "@/lib/notifications";
import { rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

const INTRO_KEYS = new Set<string>(INTRODUCTION_TEMPLATE_KEYS);

type DiscoveryAction = "interest" | "like" | "pass" | "intro";

export type LikedTarget = { kind: "photo" | "prompt"; ref: string };

export async function performDiscoveryAction(env: CloudflareEnv, viewerId: string, body: { targetUserId?: string; action?: DiscoveryAction; templateKey?: IntroductionTemplateKey; liked?: LikedTarget }) {
  const restricted = await rejectRestrictedAccount(env.DB, viewerId);
  if (restricted) return restricted;
  const [appSettings, productSettings, plusStatus] = await Promise.all([
    getAppSettings(env.DB),
    getProductSettings(env.DB),
    getTunuPlusStatus(env, viewerId),
  ]);

  const targetUserId = String(body.targetUserId || "");
  const requestedAction = body.action;
  const action = requestedAction === "like" ? "interest" : requestedAction;

  if (action === "intro" && !appSettings.introductionsEnabled) {
    return NextResponse.json({ error: "Introductions are temporarily unavailable." }, { status: 403 });
  }

  if (!targetUserId || targetUserId === viewerId || !["interest", "pass", "intro"].includes(String(action))) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const target = await env.DB.prepare(`
    SELECT
      p.user_id,
      p.is_seeded,
      COALESCE((SELECT us.allow_introductions FROM user_settings us WHERE us.user_id = p.user_id), 0) AS allow_introductions
    FROM profiles p
    JOIN users u ON u.id = p.user_id
    WHERE p.user_id = ?
      AND p.profile_completed_at IS NOT NULL
      AND p.is_discoverable = 1
      AND u.status = 'active'
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = p.user_id)
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
           OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
      )
      AND (
        COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
        OR NOT EXISTS (
          SELECT 1 FROM tunu_plus_access tpe
          WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
        )
        OR EXISTS (
          SELECT 1 FROM likes incognito_like
          WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = ?
        )
      )
    LIMIT 1
  `).bind(targetUserId, viewerId, viewerId, viewerId, viewerId).first<{ user_id: string; is_seeded: number; allow_introductions: number }>();

  if (!target) return NextResponse.json({ error: "This profile is no longer available." }, { status: 404 });

  if (target.is_seeded && !appSettings.seededProfilesEnabled) return NextResponse.json({ error: "This profile is no longer available." }, { status: 404 });
  let alreadyInterested = false;
  if (action === "interest" && !target.is_seeded) {
    const existingInterest = await env.DB.prepare("SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1").bind(viewerId, targetUserId).first();
    if (existingInterest) {
      alreadyInterested = true;
      const match = await env.DB.prepare("SELECT id FROM matches WHERE unmatched_at IS NULL AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)) LIMIT 1").bind(viewerId, targetUserId, targetUserId, viewerId).first();
      const reciprocal = await env.DB.prepare("SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1").bind(targetUserId, viewerId).first();
      if (match || !reciprocal) return NextResponse.json({ ok: true, matched: Boolean(match), alreadyInterested: true });
    }
  }

  const now = Math.floor(Date.now() / 1000);

  if (!target.is_seeded && !alreadyInterested && !plusStatus.active && (action === "interest" || action === "intro")) {
    const dayStart = Math.floor(now / 86400) * 86400;
    const usage = await env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM likes WHERE sender_id = ? AND created_at >= ?) AS likes_today,
        (SELECT COUNT(*) FROM introductions WHERE sender_id = ? AND created_at >= ?) AS introductions_today
    `).bind(viewerId, dayStart, viewerId, dayStart).first<{
      likes_today: number;
      introductions_today: number;
    }>();

    const likesToday = Number(usage?.likes_today || 0);
    const introductionsToday = Number(usage?.introductions_today || 0);

    if (productSettings.freeDailyLikes > 0 && likesToday >= productSettings.freeDailyLikes) {
      return NextResponse.json({
        error: `You’ve reached today’s ${productSettings.freeDailyLikes}-like limit. Upgrade to TUNU+ for unlimited likes, or try again tomorrow.`,
        limit: "likes",
      }, { status: 429 });
    }
    if (action === "intro" && productSettings.freeDailyIntroductions > 0 && introductionsToday >= productSettings.freeDailyIntroductions) {
      return NextResponse.json({
        error: `You’ve reached today’s ${productSettings.freeDailyIntroductions}-introduction limit. Upgrade to TUNU+ for unlimited introductions, or try again tomorrow.`,
        limit: "introductions",
      }, { status: 429 });
    }
  }

  if (target.is_seeded) {
    if (action === "intro") {
      return NextResponse.json({
        error: "Messaging isn’t available for beta test profiles. You’ll be able to message real members when you match.",
        seeded: true,
      }, { status: 403 });
    }

    await env.DB.prepare(`
      INSERT INTO seeded_profile_actions (viewer_user_id, seeded_user_id, action, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(viewer_user_id, seeded_user_id)
      DO UPDATE SET action = excluded.action, created_at = excluded.created_at
    `).bind(viewerId, targetUserId, action, now).run();

    await tryTrackEvent(env, {
      userId: viewerId,
      name: "first_swipe",
      dedupeKey: `first_swipe:${viewerId}`,
      createdAt: now,
    });

    return NextResponse.json({ ok: true, matched: false, seeded: true });
  }

  if (action === "pass") {
    await env.DB.prepare(`
      INSERT OR IGNORE INTO passes (sender_id, recipient_id, created_at)
      VALUES (?, ?, ?)
    `).bind(viewerId, targetUserId, now).run();
    await tryTrackEvent(env, {
      userId: viewerId,
      name: "first_swipe",
      dedupeKey: `first_swipe:${viewerId}`,
      createdAt: now,
    });
    return NextResponse.json({ ok: true, matched: false });
  }

  // A like can point at one of the member's own photos or prompts.
  const liked = body.liked ?? null;
  if (liked) {
    const exists = liked.kind === "photo"
      ? await env.DB.prepare("SELECT 1 FROM profile_photos WHERE user_id = ? AND id = ? LIMIT 1").bind(targetUserId, liked.ref).first()
      : await env.DB.prepare("SELECT 1 FROM profile_prompts WHERE user_id = ? AND prompt_key = ? LIMIT 1").bind(targetUserId, liked.ref).first();
    if (!exists) return NextResponse.json({ error: "That part of the profile has changed. Refresh and try again." }, { status: 400 });
  }

  let introduced = false;
  let introductionTemplateKey: string | null = null;
  if (action === "intro") {
    const templateKey = String(body.templateKey || "");
    if (!target.allow_introductions) {
      return NextResponse.json({ error: "This member is only accepting messages after a match." }, { status: 403 });
    }
    if (!INTRO_KEYS.has(templateKey)) {
      return NextResponse.json({ error: "Choose one of TUNU’s introduction messages." }, { status: 400 });
    }

    await env.DB.prepare(`
      INSERT OR IGNORE INTO introductions (sender_id, recipient_id, template_key, created_at)
      VALUES (?, ?, ?, ?)
    `).bind(viewerId, targetUserId, templateKey, now).run();
    introduced = true;
    introductionTemplateKey = templateKey;
  }

  // Meet treats old swipe-left records as legacy history, not a permanent rejection.
  // If the member now explicitly shows interest, clear any old pass first.
  await env.DB.prepare(`
    DELETE FROM passes WHERE sender_id = ? AND recipient_id = ?
  `).bind(viewerId, targetUserId).run();

  const likeInsert = await env.DB.prepare(`
    INSERT OR IGNORE INTO likes (sender_id, recipient_id, created_at, liked_kind, liked_ref)
    VALUES (?, ?, ?, ?, ?)
  `).bind(viewerId, targetUserId, now, liked?.kind ?? null, liked?.ref ?? null).run();
  const interestCreated = Boolean(likeInsert.meta.changes);

  if (action === "interest") {
    await tryTrackEvent(env, {
      userId: viewerId,
      name: "first_swipe",
      dedupeKey: `first_swipe:${viewerId}`,
      createdAt: now,
    });
  }

  const reciprocal = await env.DB.prepare(`
    SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1
  `).bind(targetUserId, viewerId).first();

  if (!reciprocal) {
    if (interestCreated) {
      await tryCreateNotification(env, {
        userId: targetUserId,
        type: introduced ? "introduction" : "like",
        payload: introduced
          ? { senderId: viewerId, templateKey: introductionTemplateKey, likedKind: liked?.kind ?? null }
          : { senderId: viewerId, likedKind: liked?.kind ?? null },
        createdAt: now,
      });
    }
    return NextResponse.json({ ok: true, matched: false, introduced, alreadyInterested: !interestCreated });
  }

  const userA = viewerId < targetUserId ? viewerId : targetUserId;
  const userB = viewerId < targetUserId ? targetUserId : viewerId;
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

  let carriedIntroduction = false;
  if (createdNewMatch) {
    const earlierIntroduction = await env.DB.prepare(`
      SELECT i.sender_id, i.template_key, i.created_at, l.liked_kind, l.liked_ref
      FROM introductions i
      LEFT JOIN likes l ON l.sender_id = i.sender_id AND l.recipient_id = i.recipient_id
      WHERE (i.sender_id = ? AND i.recipient_id = ?)
         OR (i.sender_id = ? AND i.recipient_id = ?)
      ORDER BY i.created_at ASC
      LIMIT 1
    `).bind(viewerId, targetUserId, targetUserId, viewerId).first<{
      sender_id: string;
      template_key: string;
      created_at: number;
      liked_kind: "photo" | "prompt" | null;
      liked_ref: string | null;
    }>();

    if (earlierIntroduction && INTRO_KEYS.has(earlierIntroduction.template_key)) {
      const likedDetail: LikedDetail | null = earlierIntroduction.liked_kind === "photo"
        ? { kind: "photo" }
        : earlierIntroduction.liked_kind === "prompt" && earlierIntroduction.liked_ref
          ? { kind: "prompt", question: PROFILE_PROMPT_LABELS[earlierIntroduction.liked_ref] || "your prompt" }
          : null;
      const introductionBody = introductionMessage(earlierIntroduction.template_key as IntroductionTemplateKey, likedDetail);
      const introductionInsert = await env.DB.prepare(`
        INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
        SELECT ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM messages WHERE conversation_id = ?)
      `).bind(
        crypto.randomUUID(),
        conversationId,
        earlierIntroduction.sender_id,
        introductionBody,
        earlierIntroduction.created_at,
        conversationId,
      ).run();
      carriedIntroduction = Boolean(introductionInsert.meta.changes);
      if (carriedIntroduction) {
        await env.DB.prepare("UPDATE conversations SET last_message_at = ? WHERE id = ?")
          .bind(earlierIntroduction.created_at, conversationId).run();
      }
    }

    await tryTrackEvent(env, {
      userId: viewerId,
      name: "match_created",
      createdAt: now,
    });
    await Promise.all([
      tryCreateNotification(env, {
        userId: viewerId,
        type: "match",
        payload: { matchId, conversationId, otherUserId: targetUserId },
        createdAt: now,
      }),
      tryCreateNotification(env, {
        userId: targetUserId,
        type: "match",
        payload: { matchId, conversationId, otherUserId: viewerId },
        createdAt: now,
      }),
    ]);
  }

  return NextResponse.json({ ok: true, matched: true, introduced, carriedIntroduction, matchId, conversationId });
}
