import type { CloudflareEnv } from "@/lib/cloudflare";

export type AnalyticsEventName =
  | "onboarding_completed"
  | "first_swipe"
  | "match_created"
  | "first_message_sent"
  | "pwa_installed"
  | "replay_used"
  | "referral_completed";

type TrackEventInput = {
  userId?: string | null;
  name: AnalyticsEventName;
  properties?: Record<string, string | number | boolean | null>;
  dedupeKey?: string | null;
  createdAt?: number;
};

export async function trackEvent(env: CloudflareEnv, input: TrackEventInput) {
  const id = crypto.randomUUID();
  const createdAt = input.createdAt ?? Math.floor(Date.now() / 1000);
  const properties = JSON.stringify(input.properties || {});
  await env.DB.prepare(`
    INSERT OR IGNORE INTO analytics_events
      (id, user_id, event_name, properties_json, dedupe_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    input.userId || null,
    input.name,
    properties,
    input.dedupeKey || null,
    createdAt,
  ).run();
}

export async function tryTrackEvent(env: CloudflareEnv, input: TrackEventInput) {
  try {
    await trackEvent(env, input);
  } catch (error) {
    console.error("TUNU analytics event failed (non-fatal)", input.name, error);
  }
}
