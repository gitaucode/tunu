import type { CloudflareEnv } from "@/lib/cloudflare";
import { z } from "zod";
import { getNativeConnections } from "@/lib/services/native-connections";
import { memberIdSchema, MeetError, requireMeetViewer } from "@/lib/services/native-meet";
import { getConnectionRows } from "@/lib/services/connections";

export const approvalSchema = z.object({ viewerUserId: memberIdSchema, allow: z.boolean() }).strict();
// Recheck live safety and relationship state in the write, not just before it.
const eligible = `EXISTS(SELECT 1 FROM matches WHERE unmatched_at IS NULL AND
 ((user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)))
 AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='active')
 AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='active')
 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?))
 AND NOT EXISTS(SELECT 1 FROM reports WHERE reporter_id=? AND reported_user_id=?)
 AND EXISTS(SELECT 1 FROM profile_photos WHERE user_id=? AND visibility='approval_required')`;
const bindings = (owner: string, viewer: string) => [owner,viewer,viewer,owner,owner,viewer,owner,viewer,viewer,owner,owner,viewer,owner];
export async function getPhotoApprovals(env: CloudflareEnv, owner: string, cursor: string|null, limit: number) {
 const page = await getNativeConnections(env, owner, 'matches', cursor, limit);
 const rows = page.entries.length ? await env.DB.prepare(`SELECT viewer_user_id FROM photo_access WHERE owner_user_id=? AND revoked_at IS NULL AND viewer_user_id IN (${page.entries.map(()=>'?').join(',')})`).bind(owner,...page.entries.map(e=>e.member.id)).all<{viewer_user_id:string}>() : {results:[]};
 const photos = await env.DB.prepare("SELECT COUNT(*) count FROM profile_photos WHERE user_id=? AND visibility='approval_required'").bind(owner).first<{count:number}>();
 return { ownerId:owner, approvalPhotoCount:Number(photos?.count||0), entries:page.entries.map(entry=>({...entry, allowed:rows.results.some(row=>row.viewer_user_id===entry.member.id)})), nextCursor:page.nextCursor };
}
export async function updatePhotoApproval(env: CloudflareEnv, owner: string, input: unknown) {
 await requireMeetViewer(env,owner);
 const parsed = approvalSchema.safeParse(input);
 if(!parsed.success || parsed.data.viewerUserId===owner) throw new MeetError('APPROVAL_INVALID','Choose a valid match and photo access action.',400);
 const {viewerUserId:viewer,allow}=parsed.data;
 // Same eligible active matches shown by the existing web Matches controls.
 const matches = await getConnectionRows(env,owner,'matches');
 if(!matches.some(row=>row.user_id===viewer)) throw new MeetError('MATCH_UNAVAILABLE','Photo access can only be shared with an available active match.',403);
 const permitted = await env.DB.prepare(`SELECT 1 WHERE ${eligible}`).bind(...bindings(owner,viewer)).first();
 if(!permitted) throw new MeetError('APPROVAL_UNAVAILABLE','Add an approval-protected photo before sharing access with a match.',400);
 const now=Math.floor(Date.now()/1000);
 if(allow) {
  const result=await env.DB.prepare(`INSERT INTO photo_access(owner_user_id,viewer_user_id,granted_at,revoked_at)
   SELECT ?,?,?,NULL WHERE ${eligible}
   ON CONFLICT(owner_user_id,viewer_user_id) DO UPDATE SET revoked_at=NULL,
    granted_at=CASE WHEN photo_access.revoked_at IS NULL THEN photo_access.granted_at ELSE excluded.granted_at END`).bind(owner,viewer,now,...bindings(owner,viewer)).run();
  if(!result.meta.changes)throw new MeetError('MATCH_UNAVAILABLE','This match changed. Refresh photo access and try again.',409);
 } else await env.DB.prepare('UPDATE photo_access SET revoked_at=? WHERE owner_user_id=? AND viewer_user_id=? AND revoked_at IS NULL').bind(now,owner,viewer).run();
 const row=await env.DB.prepare(`SELECT 1 FROM photo_access WHERE owner_user_id=? AND viewer_user_id=? AND revoked_at IS NULL AND ${eligible}`).bind(owner,viewer,...bindings(owner,viewer)).first();
 return {ownerId:owner,viewerUserId:viewer,allowed:Boolean(row)};
}
