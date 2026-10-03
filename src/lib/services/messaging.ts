import type { CloudflareEnv } from "@/lib/cloudflare";
import { tryCreateNotification } from "@/lib/notifications";
import { tryTrackEvent } from "@/lib/analytics";
import { z } from "zod";

export class MessagingError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
export const messagingId = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
export const sendMessageSchema = z.object({ body: z.string().trim().min(1).max(2000), clientMessageId: z.string().uuid().optional() }).strict();
export type MessageRow = { id: string; sender_id: string; body: string; created_at: number; read_at: number | null };
export type ConversationRow = { id: string; recipient_id: string; display_name: string; photo_id: string | null; interest_label: string | null; prompt_answer: string | null; created_at: number; sort_at: number; last_message_at: number | null; last_message: string | null; unread_count: number };
// Reports do not end matches or disable existing conversations in the web product.
// Discovery visibility/preferences likewise do not terminate a relationship.
const conversationSelect = `SELECT c.id, p.user_id AS recipient_id,p.display_name,
  pp.id AS photo_id,c.created_at,c.last_message_at,COALESCE(c.last_message_at,c.created_at) AS sort_at,
  (SELECT i.label FROM profile_interests pi JOIN interests i ON i.id=pi.interest_id WHERE pi.user_id=p.user_id ORDER BY i.label LIMIT 1) AS interest_label,
  (SELECT answer FROM profile_prompts WHERE user_id=p.user_id ORDER BY position LIMIT 1) AS prompt_answer,
  (SELECT body FROM messages WHERE conversation_id=c.id AND deleted_at IS NULL ORDER BY created_at DESC,id DESC LIMIT 1) AS last_message,
  (SELECT COUNT(*) FROM messages WHERE conversation_id=c.id AND sender_id<>v.id AND read_at IS NULL AND deleted_at IS NULL) AS unread_count
  FROM conversations c JOIN matches m ON m.id=c.match_id CROSS JOIN (SELECT ? AS id) v
  JOIN users me ON me.id=v.id
  JOIN profiles p ON p.user_id=CASE WHEN m.user_a_id=v.id THEN m.user_b_id ELSE m.user_a_id END
  JOIN users other ON other.id=p.user_id
  LEFT JOIN profile_photos pp ON pp.user_id=p.user_id AND pp.is_primary=1
  WHERE m.unmatched_at IS NULL AND (m.user_a_id=v.id OR m.user_b_id=v.id)
  AND me.status NOT IN ('suspended','banned','deleted') AND other.status NOT IN ('suspended','banned','deleted')
  AND NOT EXISTS(SELECT 1 FROM blocks WHERE (blocker_id=v.id AND blocked_id=p.user_id) OR (blocker_id=p.user_id AND blocked_id=v.id))`;
export async function requireMessagingAccount(env: CloudflareEnv, viewer: string) {
  const account = await env.DB.prepare("SELECT status FROM users WHERE id=?").bind(viewer).first<{status:string}>();
  if (!account || ["suspended","banned","deleted"].includes(account.status)) throw new MessagingError("ACCOUNT_RESTRICTED", "This account is not active.", 403);
}
export async function conversationRows(env: CloudflareEnv, viewer: string, limit?: number, after?: {time:number;id:string} | null) {
  await requireMessagingAccount(env,viewer);
  return (await env.DB.prepare(`${conversationSelect} ${after ? "AND (COALESCE(c.last_message_at,c.created_at)<? OR (COALESCE(c.last_message_at,c.created_at)=? AND c.id>?))" : ""}
    ORDER BY COALESCE(c.last_message_at,c.created_at) DESC,c.id ASC ${limit ? "LIMIT ?" : ""}`)
    .bind(viewer,...(after?[after.time,after.time,after.id]:[]),...(limit?[limit]:[])).all<ConversationRow>()).results;
}
export async function requireConversation(env: CloudflareEnv, viewer: string, id: string) {
  await requireMessagingAccount(env,viewer);
  if (!messagingId.safeParse(id).success) throw new MessagingError("CONVERSATION_UNAVAILABLE", "This conversation is no longer available.",404);
  const row=await env.DB.prepare(`${conversationSelect} AND c.id=? LIMIT 1`).bind(viewer,id).first<ConversationRow>();
  if (!row) throw new MessagingError("CONVERSATION_UNAVAILABLE", "This conversation is no longer available.",404);
  return row;
}
export async function resolveConversation(env: CloudflareEnv, viewer: string, member: string) {
  if (!messagingId.safeParse(member).success || viewer===member) throw new MessagingError("CONVERSATION_UNAVAILABLE", "A current match is required to message this member.",404);
  await requireMessagingAccount(env,viewer);
  const row=await env.DB.prepare(`${conversationSelect} AND p.user_id=? LIMIT 1`).bind(viewer,member).first<ConversationRow>();
  if (!row) throw new MessagingError("CONVERSATION_UNAVAILABLE", "A current match is required to message this member.",404);
  return row; // Matches already create the canonical conversation; never invent another.
}
export async function messageRows(env: CloudflareEnv, viewer: string, id: string, limit=200, before?: {time:number;id:string}|null) {
  await requireConversation(env,viewer,id);
  return (await env.DB.prepare(`SELECT id,sender_id,body,created_at,read_at FROM messages
    WHERE conversation_id=? AND deleted_at IS NULL ${before?"AND (created_at<? OR (created_at=? AND id<?))":""}
    ORDER BY created_at DESC,id DESC LIMIT ?`).bind(id,...(before?[before.time,before.time,before.id]:[]),limit).all<MessageRow>()).results.reverse();
}
export async function sendTextMessage(env: CloudflareEnv, viewer: string, id: string, input: unknown) {
  const parsed=sendMessageSchema.safeParse(input);
  if (!parsed.success) throw new MessagingError("MESSAGE_INVALID","Messages must be between 1 and 2000 characters, with a valid retry ID.",400);
  const conversation=await requireConversation(env,viewer,id);
  const text=parsed.data.body, messageId=parsed.data.clientMessageId || crypto.randomUUID();
  const existing=await env.DB.prepare("SELECT id,conversation_id,sender_id,body,created_at,read_at,deleted_at FROM messages WHERE id=?").bind(messageId).first<MessageRow & {conversation_id:string;deleted_at:number|null}>();
  if (existing) {
    if (existing.deleted_at!==null || existing.conversation_id!==id || existing.sender_id!==viewer || existing.body!==text) throw new MessagingError("MESSAGE_CONFLICT","This message ID was already used. Send a new message instead.",409);
    return existing;
  }
  const now=Math.floor(Date.now()/1000);
  // Recheck live membership, both account restrictions and blocks inside the write.
  const batch=await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO messages(id,conversation_id,sender_id,body,created_at)
      SELECT ?,c.id,?,?,? FROM (${conversationSelect}) c WHERE c.id=?`).bind(messageId,viewer,text,now,viewer,id),
    env.DB.prepare(`UPDATE conversations SET last_message_at=MAX(COALESCE(last_message_at,0),
      (SELECT created_at FROM messages WHERE id=? AND conversation_id=? AND sender_id=?))
      WHERE id=? AND EXISTS(SELECT 1 FROM messages WHERE id=? AND conversation_id=? AND sender_id=?)`).bind(messageId,id,viewer,id,messageId,id,viewer),
    env.DB.prepare("DELETE FROM conversation_typing WHERE conversation_id=? AND user_id=?").bind(id,viewer),
  ]);
  const saved=await env.DB.prepare("SELECT id,conversation_id,sender_id,body,created_at,read_at,deleted_at FROM messages WHERE id=?").bind(messageId).first<MessageRow & {conversation_id:string;deleted_at:number|null}>();
  if (!saved) { await requireConversation(env,viewer,id); throw new MessagingError("MESSAGE_UNAVAILABLE","Your message could not be saved. Please retry.",503); }
  if (saved.deleted_at!==null || saved.conversation_id!==id || saved.sender_id!==viewer || saved.body!==text) throw new MessagingError("MESSAGE_CONFLICT","This message ID was already used. Send a new message instead.",409);
  if (batch[0].meta.changes) {
    await tryCreateNotification(env,{userId:conversation.recipient_id,type:"message",payload:{conversationId:id,senderId:viewer,messageId},createdAt:saved.created_at});
    await tryTrackEvent(env,{userId:viewer,name:"first_message_sent",dedupeKey:`first_message_sent:${viewer}`,createdAt:saved.created_at});
  }
  return saved;
}
export async function markConversationRead(env: CloudflareEnv, viewer: string, id: string, through?: string) {
  await requireConversation(env,viewer,id);
  const boundary=through ? await env.DB.prepare("SELECT created_at,id FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL").bind(through,id).first<{created_at:number;id:string}>() : null;
  if (through && !boundary) throw new MessagingError("MESSAGE_INVALID","Choose a message from this conversation.",400);
  const now=Math.floor(Date.now()/1000);
  await env.DB.batch([
    env.DB.prepare(`UPDATE messages SET read_at=? WHERE conversation_id=? AND sender_id<>? AND read_at IS NULL AND deleted_at IS NULL
      ${boundary?"AND (created_at<? OR (created_at=? AND id<=?))":""}`).bind(now,id,viewer,...(boundary?[boundary.created_at,boundary.created_at,boundary.id]:[])),
    env.DB.prepare(`UPDATE notifications SET read_at=? WHERE user_id=? AND type='message' AND read_at IS NULL
      AND json_extract(payload_json,'$.conversationId')=?
      ${boundary?"AND (json_extract(payload_json,'$.messageId') IS NULL OR json_extract(payload_json,'$.messageId') IN (SELECT id FROM messages WHERE conversation_id=? AND read_at IS NOT NULL))":""}`).bind(now,viewer,id,...(boundary?[id]:[])),
  ]);
}
export async function setConversationTyping(env: CloudflareEnv, viewer: string, id: string, typing: boolean) {
  await requireConversation(env,viewer,id);
  if (typing) await env.DB.prepare(`INSERT INTO conversation_typing(conversation_id,user_id,expires_at) VALUES(?,?,?)
    ON CONFLICT(conversation_id,user_id) DO UPDATE SET expires_at=excluded.expires_at`).bind(id,viewer,Math.floor(Date.now()/1000)+5).run();
  else await env.DB.prepare("DELETE FROM conversation_typing WHERE conversation_id=? AND user_id=?").bind(id,viewer).run();
}
