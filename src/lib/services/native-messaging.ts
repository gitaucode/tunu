import { z } from "zod";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { canSeeOriginalPhoto, getPhotoAccess } from "@/lib/services/photo-access";
import { conversationRows, messageRows, messagingId, MessagingError, requireConversation, type ConversationRow, type MessageRow } from "@/lib/services/messaging";
const cursorSchema=z.object({v:z.literal(1),viewer:messagingId,scope:messagingId,time:z.number().int().nonnegative(),id:messagingId}).strict();
export function decodeMessagingCursor(raw:string|null,viewer:string,scope:string) {
  if (!raw) return null;
  try {
    if (raw.length>768 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw Error();
    const value=cursorSchema.parse(JSON.parse(atob(raw.replaceAll('-','+').replaceAll('_','/'))));
    if (value.viewer!==viewer || value.scope!==scope) throw Error();
    return value;
  } catch { throw new MessagingError("CURSOR_INVALID","Refresh to load this conversation again.",400); }
}
function encodeCursor(viewer:string,scope:string,time:number,id:string) {
  return btoa(JSON.stringify({v:1,viewer,scope,time,id})).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function publicMessage(row:MessageRow,viewer:string) { return {id:row.id,mine:row.sender_id===viewer,body:row.body,createdAt:row.created_at}; }
export async function publicConversation(env:CloudflareEnv,viewer:string,row:ConversationRow) {
  const photo=row.photo_id?await getPhotoAccess(env,viewer,row.photo_id):null;
  const allowed=photo && photo.user_id===row.recipient_id && canSeeOriginalPhoto(photo.visibility,false,Boolean(photo.blocked),Boolean(photo.matched),Boolean(photo.approved));
  return {id:row.id,member:{id:row.recipient_id,displayName:row.display_name,
    photo:photo?{visibility:photo.visibility,locked:!allowed,url:allowed?`/api/v1/conversations/${row.id}/photo`:null}:null},
    lastMessage:row.last_message?.slice(0,180)||null,lastMessageAt:row.last_message_at,unreadCount:Number(row.unread_count)};
}
export async function nativeConversations(env:CloudflareEnv,viewer:string,cursor:string|null,limit:number) {
  const rows=await conversationRows(env,viewer,limit+1,decodeMessagingCursor(cursor,viewer,'conversations'));
  const page=rows.slice(0,limit), last=page.at(-1);
  return {conversations:await Promise.all(page.map(row=>publicConversation(env,viewer,row))),
    nextCursor:rows.length>limit&&last?encodeCursor(viewer,'conversations',last.sort_at,last.id):null};
}
export async function nativeMessages(env:CloudflareEnv,viewer:string,id:string,cursor:string|null,limit:number) {
  const row=await requireConversation(env,viewer,id);
  const rows=await messageRows(env,viewer,id,limit+1,decodeMessagingCursor(cursor,viewer,id));
  const older=rows.length>limit, page=older?rows.slice(1):rows;
  return {conversation:await publicConversation(env,viewer,row),requestId:crypto.randomUUID(),messages:page.map(message=>publicMessage(message,viewer)),
    olderCursor:older&&page[0]?encodeCursor(viewer,id,page[0].created_at,page[0].id):null};
}
