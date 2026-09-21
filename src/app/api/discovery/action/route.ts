import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAppSettings } from "@/lib/app-settings";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getProductSettings } from "@/lib/product-settings";
import { INTRODUCTION_TEMPLATES, INTRODUCTION_TEMPLATE_KEYS, type IntroductionTemplateKey } from "@/lib/introductions";
import { tryCreateNotification } from "@/lib/notifications";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

const INTRO_KEYS = new Set<string>(INTRODUCTION_TEMPLATE_KEYS);

type DiscoveryAction = "interest" | "like" | "pass" | "intro";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const [appSettings, productSettings, plusStatus] = await Promise.all([
    getAppSettings(env.DB),
    getProductSettings(env.DB),
    getTunuPlusStatus(env, session.user.id),
  ]);

  const body = await request.json().catch(() => ({})) as {
    targetUserId?: string;
    action?: DiscoveryAction;
    templateKey?: IntroductionTemplateKey;
  };
  const targetUserId = String(body.targetUserId || "");
  const requestedAction = body.action;
  const action = requestedAction === "like" ? "interest" : requestedAction;

  if (action === "intro" && !appSettings.introductionsEnabled) {
    return NextResponse.json({ error: "Introductions are temporarily unavailable." }, { status: 403 });
  }

  if (!targetUserId || targetUserId === session.user.id || !["interest", "pass", "intro"].includes(String(action))) {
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
  `).bind(targetUserId, session.user.id, session.user.id, session.user.id).first<{ user_id: string; is_seeded: number; allow_introductions: number }>();

  if (!target) return NextResponse.json({ error: "This profile is no longer available." }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);

  if (!target.is_seeded && !plusStatus.active && (action === "interest" || action === "intro")) {
    const dayStart = Math.floor(now / 86400) * 86400;
    const usage = await env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM likes WHERE sender_id = ? AND created_at >= ?) AS likes_today,
        (SELECT COUNT(*) FROM introductions WHERE sender_id = ? AND created_at >= ?) AS introductions_today
    `).bind(session.user.id, dayStart, session.user.id, dayStart).first<{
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
    `).bind(session.user.id, targetUserId, action, now).run();

    await tryTrackEvent(env, {
      userId: session.user.id,
      name: "first_swipe",
      dedupeKey: `first_swipe:${session.user.id}`,
      createdAt: now,
    });

    return NextResponse.json({ ok: true, matched: false, seeded: true });
  }

  if (action === "pass") {
    await env.DB.prepare(`
      INSERT OR IGNORE INTO passes (sender_id, recipient_id, created_at)
      VALUES (?, ?, ?)
    `).bind(session.user.id, targetUserId, now).run();
    await tryTrackEvent(env, {
      userId: session.user.id,
      name: "first_swipe",
      dedupeKey: `first_swipe:${session.user.id}`,
      createdAt: now,
    });
    return NextResponse.json({ ok: true, matched: false });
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
    `).bind(session.user.id, targetUserId, templateKey, now).run();
    introduced = true;
    introductionTemplateKey = templateKey;
  }

  // Meet treats old swipe-left records as legacy history, not a permanent rejection.
  // If the member now explicitly shows interest, clear any old pass first.
  await env.DB.prepare(`
    DELETE FROM passes WHERE sender_id = ? AND recipient_id = ?
  `).bind(session.user.id, targetUserId).run();

  const likeInsert = await env.DB.prepare(`
    INSERT OR IGNORE INTO likes (sender_id, recipient_id, created_at)
    VALUES (?, ?, ?)
  `).bind(session.user.id, targetUserId, now).run();
  const interestCreated = Boolean(likeInsert.meta.changes);

  if (action === "interest") {
    await tryTrackEvent(env, {
      userId: session.user.id,
      name: "first_swipe",
      dedupeKey: `first_swipe:${session.user.id}`,
      createdAt: now,
    });
  }

  const reciprocal = await env.DB.prepare(`
    SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1
  `).bind(targetUserId, session.user.id).first();

  if (!reciprocal) {
    if (interestCreated) {
      await tryCreateNotification(env, {
        userId: targetUserId,
        type: introduced ? "introduction" : "like",
        payload: introduced
          ? { senderId: session.user.id, templateKey: introductionTemplateKey }
          : { senderId: session.user.id },
        createdAt: now,
      });
    }
    return NextResponse.json({ ok: true, matched: false, introduced, alreadyInterested: !interestCreated });
  }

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

  let carriedIntroduction = false;
  if (createdNewMatch) {
    const earlierIntroduction = await env.DB.prepare(`
      SELECT sender_id, template_key, created_at
      FROM introductions
      WHERE (sender_id = ? AND recipient_id = ?)
         OR (sender_id = ? AND recipient_id = ?)
      ORDER BY created_at ASC
      LIMIT 1
    `).bind(session.user.id, targetUserId, targetUserId, session.user.id).first<{
      sender_id: string;
      template_key: string;
      created_at: number;
    }>();

    if (earlierIntroduction && INTRO_KEYS.has(earlierIntroduction.template_key)) {
      const introductionBody = INTRODUCTION_TEMPLATES[earlierIntroduction.template_key as IntroductionTemplateKey];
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
      userId: session.user.id,
      name: "match_created",
      createdAt: now,
    });
    await Promise.all([
      tryCreateNotification(env, {
        userId: session.user.id,
        type: "match",
        payload: { matchId, conversationId, otherUserId: targetUserId },
        createdAt: now,
      }),
      tryCreateNotification(env, {
        userId: targetUserId,
        type: "match",
        payload: { matchId, conversationId, otherUserId: session.user.id },
        createdAt: now,
      }),
    ]);
  }

  return NextResponse.json({ ok: true, matched: true, introduced, carriedIntroduction, matchId, conversationId });
}
