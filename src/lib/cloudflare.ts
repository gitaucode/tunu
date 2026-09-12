import { getCloudflareContext } from "@opennextjs/cloudflare";

export type CloudflareEnv = {
  DB: D1Database;
  PROFILE_PHOTOS: R2Bucket;
  BETTER_AUTH_SECRET: string;
  RESEND_API_KEY?: string;
  VIOLET_EMAIL_FROM?: string;
};

export async function getCloudflareEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as CloudflareEnv;
}
