import { z } from 'zod';
import type { CloudflareEnv } from '@/lib/cloudflare';
import { MeetError } from '@/lib/services/native-meet';
export const notificationPreferencesSchema=z.object({matches:z.boolean(),messages:z.boolean(),likes:z.boolean(),introductions:z.boolean(),emailActivity:z.boolean()}).strict();
export async function getNotificationPreferences(env:CloudflareEnv,userId:string){
  const row=await env.DB.prepare('SELECT push_matches,push_messages,push_likes,push_introductions,email_activity FROM user_settings WHERE user_id=?').bind(userId).first<Record<string,number>>();
  return {matches:row?.push_matches!==0,messages:row?.push_messages!==0,likes:row?.push_likes!==0,introductions:row?.push_introductions!==0,emailActivity:row?.email_activity===1};
}
export async function saveNotificationPreferences(env:CloudflareEnv,userId:string,input:unknown){
  const parsed=notificationPreferencesSchema.safeParse(input);
  if(!parsed.success)throw new MeetError('PUSH_INVALID','Invalid notification preferences.',400);
  const p=parsed.data;
  await env.DB.prepare(`INSERT INTO user_settings(user_id,push_matches,push_messages,push_likes,push_introductions,email_activity,updated_at)
    VALUES(?,?,?,?,?,?,unixepoch()) ON CONFLICT(user_id) DO UPDATE SET push_matches=excluded.push_matches,push_messages=excluded.push_messages,
    push_likes=excluded.push_likes,push_introductions=excluded.push_introductions,email_activity=excluded.email_activity,updated_at=excluded.updated_at`)
    .bind(userId,+p.matches,+p.messages,+p.likes,+p.introductions,+p.emailActivity).run();
  return getNotificationPreferences(env,userId);
}
