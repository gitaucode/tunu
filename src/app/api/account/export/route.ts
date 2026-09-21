import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function GET(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const userId = session.user.id;

  const [
    account,
    profile,
    profileAttributes,
    datingIntentions,
    relationshipStyles,
    petPreferences,
    languages,
    sensitivePreferences,
    preferences,
    settings,
    interests,
    prompts,
    photos,
    likes,
    passes,
    favorites,
    matches,
    messages,
    blocks,
    reports,
    notifications,
    referrals,
    analytics,
  ] = await Promise.all([
    env.DB.prepare(`
      SELECT u.id, u.email, u.status, u.email_verified_at, u.created_at, u.updated_at,
             au.name, au."emailVerified" AS email_verified
      FROM users u
      LEFT JOIN "user" au ON au.id = u.id
      WHERE u.id = ? LIMIT 1
    `).bind(userId).first(),
    env.DB.prepare("SELECT * FROM profiles WHERE user_id = ? LIMIT 1").bind(userId).first(),
    env.DB.prepare("SELECT * FROM profile_attributes WHERE user_id = ? LIMIT 1").bind(userId).first(),
    env.DB.prepare("SELECT intention, position FROM profile_dating_intentions WHERE user_id = ? ORDER BY position").bind(userId).all(),
    env.DB.prepare("SELECT relationship_style FROM profile_relationship_styles WHERE user_id = ? ORDER BY relationship_style").bind(userId).all(),
    env.DB.prepare("SELECT pet_preference FROM profile_pets WHERE user_id = ? ORDER BY pet_preference").bind(userId).all(),
    env.DB.prepare("SELECT language, custom_label FROM profile_languages WHERE user_id = ? ORDER BY language").bind(userId).all(),
    env.DB.prepare("SELECT dating_privacy, updated_at FROM profile_sensitive_preferences WHERE user_id = ? LIMIT 1").bind(userId).first(),
    env.DB.prepare("SELECT * FROM dating_preferences WHERE user_id = ? LIMIT 1").bind(userId).first(),
    env.DB.prepare("SELECT * FROM user_settings WHERE user_id = ? LIMIT 1").bind(userId).first(),
    env.DB.prepare(`
      SELECT i.id, i.slug, i.label
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      WHERE pi.user_id = ?
      ORDER BY i.label
    `).bind(userId).all(),
    env.DB.prepare("SELECT id, prompt_key, answer, position FROM profile_prompts WHERE user_id = ? ORDER BY position").bind(userId).all(),
    env.DB.prepare(`
      SELECT id, visibility, position, is_primary, moderation_status, created_at
      FROM profile_photos WHERE user_id = ? ORDER BY position
    `).bind(userId).all(),
    env.DB.prepare("SELECT recipient_id, created_at FROM likes WHERE sender_id = ? ORDER BY created_at DESC").bind(userId).all(),
    env.DB.prepare("SELECT recipient_id, created_at FROM passes WHERE sender_id = ? ORDER BY created_at DESC").bind(userId).all(),
    env.DB.prepare("SELECT target_user_id, created_at FROM profile_favorites WHERE viewer_user_id = ? ORDER BY created_at DESC").bind(userId).all(),
    env.DB.prepare(`
      SELECT id, user_a_id, user_b_id, created_at, unmatched_at
      FROM matches
      WHERE user_a_id = ? OR user_b_id = ?
      ORDER BY created_at DESC
    `).bind(userId, userId).all(),
    env.DB.prepare(`
      SELECT msg.id, msg.conversation_id, msg.sender_id, msg.body, msg.created_at, msg.read_at, msg.deleted_at
      FROM messages msg
      JOIN conversations c ON c.id = msg.conversation_id
      JOIN matches m ON m.id = c.match_id
      WHERE m.user_a_id = ? OR m.user_b_id = ?
      ORDER BY msg.created_at ASC
    `).bind(userId, userId).all(),
    env.DB.prepare("SELECT blocked_id, created_at FROM blocks WHERE blocker_id = ? ORDER BY created_at DESC").bind(userId).all(),
    env.DB.prepare(`
      SELECT id, reported_user_id, conversation_id, message_id, category, details, status, created_at, updated_at
      FROM reports WHERE reporter_id = ? ORDER BY created_at DESC
    `).bind(userId).all(),
    env.DB.prepare("SELECT id, type, payload_json, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC").bind(userId).all(),
    env.DB.prepare(`
      SELECT id, inviter_user_id, invited_user_id, code, status, reward_days, created_at, qualified_at
      FROM referrals
      WHERE inviter_user_id = ? OR invited_user_id = ?
      ORDER BY created_at DESC
    `).bind(userId, userId).all(),
    env.DB.prepare(`
      SELECT event_name, properties_json, created_at
      FROM analytics_events WHERE user_id = ? ORDER BY created_at DESC
    `).bind(userId).all(),
  ]);

  const exportData = {
    exportedAt: new Date().toISOString(),
    account,
    profile,
    profileAttributes,
    datingIntentions: datingIntentions.results,
    relationshipStyles: relationshipStyles.results,
    petPreferences: petPreferences.results,
    languages: languages.results,
    sensitivePreferences,
    datingPreferences: preferences,
    settings,
    interests: interests.results,
    prompts: prompts.results,
    photos: photos.results,
    activity: {
      likesSent: likes.results,
      passes: passes.results,
      favorites: favorites.results,
      matches: matches.results,
      messages: messages.results,
      blocks: blocks.results,
      reportsSubmitted: reports.results,
      notifications: notifications.results,
      referrals: referrals.results,
      analytics: analytics.results,
    },
    note: "Authentication passwords, provider tokens and secret credentials are never included in this export.",
  };

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="tunu-data-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
