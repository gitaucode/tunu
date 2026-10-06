import { z } from 'zod';
import type { CloudflareEnv } from '@/lib/cloudflare';
import { MeetError, requireMeetViewer } from '@/lib/services/native-meet';

export const installationSchema = z.object({ installationId: z.string().uuid() }).strict();
export const registrationSchema = installationSchema.extend({
  token: z.string().max(256).regex(/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,200}\]$/),
  platform: z.enum(['android','ios']),
}).strict();

export async function registerPushDevice(env: CloudflareEnv, userId: string, sessionId: string, input: unknown) {
  await requireMeetViewer(env,userId);
  const parsed=registrationSchema.safeParse(input);
  if(!parsed.success) throw new MeetError('PUSH_INVALID','Invalid notification registration.',400);
  const {installationId,token,platform}=parsed.data;
  const session=await env.DB.prepare('SELECT 1 FROM "session" WHERE id=? AND "userId"=? AND "expiresAt">?').bind(sessionId,userId,Date.now()).first();
  if(!session)throw new MeetError('UNAUTHORIZED','Sign in again to enable notifications.',401);
  const id=crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM native_push_devices WHERE expo_token=? AND installation_id<>?').bind(token,installationId),
    env.DB.prepare(`INSERT INTO native_push_devices(id,installation_id,user_id,session_id,expo_token,platform,updated_at)
      VALUES(?,?,?,?,?,?,unixepoch()) ON CONFLICT(installation_id) DO UPDATE SET id=CASE WHEN native_push_devices.user_id=excluded.user_id
        AND native_push_devices.session_id=excluded.session_id AND native_push_devices.expo_token=excluded.expo_token THEN native_push_devices.id ELSE excluded.id END,user_id=excluded.user_id,
      session_id=excluded.session_id,expo_token=excluded.expo_token,platform=excluded.platform,updated_at=excluded.updated_at`)
      .bind(id,installationId,userId,sessionId,token,platform),
  ]);
  return {ownerId:userId,registered:true};
}
export async function unregisterPushDevice(env: CloudflareEnv,userId:string,sessionId:string,input:unknown){
  const parsed=installationSchema.safeParse(input);
  if(!parsed.success)throw new MeetError('PUSH_INVALID','Invalid notification registration.',400);
  // An old account/session cannot remove the replacement registration.
  await env.DB.prepare('DELETE FROM native_push_devices WHERE installation_id=? AND user_id=? AND session_id=?').bind(parsed.data.installationId,userId,sessionId).run();
  return {ownerId:userId,registered:false};
}
