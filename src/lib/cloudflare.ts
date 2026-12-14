import { getCloudflareContext } from "@opennextjs/cloudflare";

export type CloudflareEnv = {
  DB: D1Database;
  PROFILE_PHOTOS: R2Bucket;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
  APP_URL?: string;
  MARKETING_URL?: string;
  ADMIN_URL?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  RESEND_API_KEY?: string;
  TUNU_EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  PAYSTACK_SECRET_KEY?: string;
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?: string;
  GOOGLE_PLAY_BILLING_ENABLED?: string;
  GOOGLE_PLAY_PUBSUB_EMAIL?: string;
  EXPO_ACCESS_TOKEN?: string;
  PAYSTACK_PLAN_KES_WEEKLY?: string;
  PAYSTACK_PLAN_KES_MONTHLY?: string;
  PAYSTACK_PLAN_KES_ANNUAL?: string;
};

export async function getCloudflareEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as CloudflareEnv;
}
