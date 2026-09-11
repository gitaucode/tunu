export type CloudflareEnv = {
  DB: D1Database;
  PROFILE_PHOTOS: R2Bucket;
  CHAT_ROOMS: DurableObjectNamespace;
  BETTER_AUTH_SECRET: string;
};
