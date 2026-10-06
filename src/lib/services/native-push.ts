import type { CloudflareEnv } from '@/lib/cloudflare';
import type { TunuNotificationType } from '@/lib/notifications';
import { getNotificationPreferences } from '@/lib/services/notification-preferences';

type Payload=Record<string,unknown>;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
// Re-evaluate immediately before delivery. Reports do not end web conversations.
export async function notificationEligible(env:CloudflareEnv,userId:string,type:TunuNotificationType,p:Payload){
  const sender=type==='match'?p.otherUserId:p.senderId;
  if(!id(sender)||sender===userId)return false;
  const account=await env.DB.prepare(`SELECT 1 FROM users me JOIN users other ON other.id=? WHERE me.id=? AND me.status='active' AND other.status='active'
    AND NOT EXISTS(SELECT 1 FROM blocks WHERE (blocker_id=me.id AND blocked_id=other.id) OR (blocker_id=other.id AND blocked_id=me.id))`).bind(sender,userId).first();
  if(!account)return false;
  if(type==='message'){
    if(!id(p.conversationId)||!id(p.messageId))return false;
    return Boolean(await env.DB.prepare(`SELECT 1 FROM messages msg JOIN conversations c ON c.id=msg.conversation_id JOIN matches m ON m.id=c.match_id
      WHERE msg.id=? AND c.id=? AND msg.sender_id=? AND msg.deleted_at IS NULL AND m.unmatched_at IS NULL
      AND ((m.user_a_id=? AND m.user_b_id=?) OR (m.user_a_id=? AND m.user_b_id=?))`).bind(p.messageId,p.conversationId,sender,userId,sender,sender,userId).first());
  }
  if(await env.DB.prepare('SELECT 1 FROM reports WHERE reporter_id=? AND reported_user_id=?').bind(userId,sender).first())return false;
  if(type==='match')return id(p.matchId)&&Boolean(await env.DB.prepare(`SELECT 1 FROM matches WHERE id=? AND unmatched_at IS NULL
    AND ((user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?))`).bind(p.matchId,userId,sender,sender,userId).first());
  return Boolean(await env.DB.prepare(`SELECT 1 FROM likes WHERE sender_id=? AND recipient_id=?`).bind(sender,userId).first());
}
const headers=(env:CloudflareEnv)=>({'Content-Type':'application/json',...(env.EXPO_ACCESS_TOKEN?.trim()?{Authorization:'Bearer '+env.EXPO_ACCESS_TOKEN.trim()}: {})});
type Ticket={status?:string;id?:string;details?:{error?:string}};
// Opportunistic, bounded receipt maintenance on new events and registration.
// Can also be called by an operator/scheduler later; no production schedule is installed here.
export async function checkExpoReceipts(env:CloudflareEnv){
  if(env.EXPO_PUSH_ENABLED!=='1')return;
  await env.DB.prepare(`DELETE FROM native_push_devices WHERE NOT EXISTS(SELECT 1 FROM "session" s WHERE s.id=native_push_devices.session_id AND s."userId"=native_push_devices.user_id AND s."expiresAt">?)`).bind(Date.now()).run();
  await env.DB.prepare("UPDATE native_push_deliveries SET state='unknown',error_code='RECEIPT_EXPIRED' WHERE state='accepted' AND created_at<=unixepoch()-86400").run();
  const rows=(await env.DB.prepare(`SELECT notification_id,registration_id,ticket_id FROM native_push_deliveries WHERE state='accepted'
    AND created_at<=unixepoch()-900 AND created_at>unixepoch()-86400 ORDER BY created_at LIMIT 50`).all<{notification_id:string;registration_id:string;ticket_id:string}>()).results;
  if(!rows.length)return;
  const response=await fetch('https://exp.host/--/api/v2/push/getReceipts',{method:'POST',headers:headers(env),body:JSON.stringify({ids:rows.map(r=>r.ticket_id)}),signal:AbortSignal.timeout(10000)});
  if(!response.ok)return;
  const body=await response.json() as {data?:Record<string,Ticket>};
  for(const r of rows){const receipt=body.data?.[r.ticket_id];if(!receipt||!['ok','error'].includes(receipt.status||''))continue;
    const error=receipt.details?.error;
    await env.DB.prepare('UPDATE native_push_deliveries SET state=?,error_code=?,checked_at=unixepoch() WHERE notification_id=? AND registration_id=? AND state=\'accepted\'').bind(receipt.status==='ok'?'delivered':'failed',error||null,r.notification_id,r.registration_id).run();
    if(error==='DeviceNotRegistered')await env.DB.prepare('DELETE FROM native_push_devices WHERE id=?').bind(r.registration_id).run();
  }
}
export async function sendExpoNotification(env:CloudflareEnv,userId:string,type:TunuNotificationType,notificationId:string,payload:Payload){
  if(env.EXPO_PUSH_ENABLED!=='1'||!['like','match','message'].includes(type))return;
  const prefs=await getNotificationPreferences(env,userId);
  if(!(type==='like'?prefs.likes:type==='match'?prefs.matches:prefs.messages)||!await notificationEligible(env,userId,type,payload))return;
  const devices=(await env.DB.prepare(`SELECT d.id,d.expo_token FROM native_push_devices d JOIN "session" s ON s.id=d.session_id AND s."userId"=d.user_id
    WHERE d.user_id=? AND s."expiresAt">? ORDER BY d.updated_at DESC LIMIT 8`).bind(userId,Date.now()).all<{id:string;expo_token:string}>()).results;
  for(const d of devices){
    const claim=await env.DB.prepare(`INSERT OR IGNORE INTO native_push_deliveries(notification_id,registration_id,state)
      SELECT ?,id,'claimed' FROM native_push_devices WHERE id=? AND user_id=? AND expo_token=?`).bind(notificationId,d.id,userId,d.expo_token).run();
    if(!claim.meta.changes)continue;
    // Recheck reassignment/logout and safety after claiming, before transport.
    const live=await env.DB.prepare(`SELECT 1 FROM native_push_devices d JOIN "session" s ON s.id=d.session_id AND s."userId"=d.user_id WHERE d.id=? AND d.user_id=? AND s."expiresAt">?`).bind(d.id,userId,Date.now()).first();
    if(!live||!await notificationEligible(env,userId,type,payload)){
      await env.DB.prepare("UPDATE native_push_deliveries SET state='failed',error_code='TARGET_UNAVAILABLE' WHERE notification_id=? AND registration_id=?").bind(notificationId,d.id).run();continue;
    }
    const data={v:1,recipientId:userId,notificationId,type};
    try{
      const res=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:headers(env),body:JSON.stringify({to:d.expo_token,title:'TUNU',body:type==='message'?'You have a new message on TUNU.':type==='match'?'You have a new match on TUNU.':'You have new interest on TUNU.',data,channelId:'tunu-activity',sound:'default'}),signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw new Error('PUSH_HTTP_'+res.status);
      const body=await res.json() as {data?:Ticket|Ticket[]};const ticket=Array.isArray(body.data)?body.data[0]:body.data;
      const accepted=ticket?.status==='ok'&&typeof ticket.id==='string';const error=ticket?.details?.error;
      await env.DB.prepare('UPDATE native_push_deliveries SET state=?,ticket_id=?,error_code=? WHERE notification_id=? AND registration_id=?').bind(accepted?'accepted':'failed',accepted?ticket!.id:null,error||(!accepted?'INVALID_TICKET':null),notificationId,d.id).run();
      if(error==='DeviceNotRegistered')await env.DB.prepare('DELETE FROM native_push_devices WHERE id=?').bind(d.id).run();
    }catch{
      // The request may already have reached Expo; never resend ambiguous attempts.
      await env.DB.prepare("UPDATE native_push_deliveries SET state='unknown',error_code='TRANSPORT_UNCONFIRMED' WHERE notification_id=? AND registration_id=?").bind(notificationId,d.id).run();
    }
  }
  await checkExpoReceipts(env);
}
