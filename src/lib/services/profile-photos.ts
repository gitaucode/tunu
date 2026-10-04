import type { CloudflareEnv } from "@/lib/cloudflare";
import { z } from "zod";
import { ALLOWED_IMAGE_TYPES,imageMimeMatchesBytes } from "@/lib/image-upload";
import { ProfileSettingsError,requireSettingsMember } from "@/lib/services/profile-settings";
type Photo={id:string;r2_key:string;blurred_r2_key:string|null;thumbnail_r2_key:string|null;visibility:string;is_primary:number;position:number};
const visibility=z.enum(["public","after_match","approval_required"]);
export const photoPatchSchema=z.object({visibility:visibility.optional(),makePrimary:z.literal(true).optional()}).strict().refine(body=>Object.keys(body).length>0,"No photo changes supplied.");
export const photoOrderSchema=z.object({photoIds:z.array(z.string().min(1).max(128)).min(1).max(6).refine(ids=>new Set(ids).size===ids.length,"Photo order contains duplicates.")}).strict();
async function owned(env:CloudflareEnv,userId:string,id:string){const photo=await env.DB.prepare("SELECT id,r2_key,blurred_r2_key,thumbnail_r2_key,visibility,is_primary,position FROM profile_photos WHERE id=? AND user_id=?").bind(id,userId).first<Photo>();if(!photo)throw new ProfileSettingsError("Photo not found.",404);return photo;}
async function cleanup(env:CloudflareEnv,keys:(string|null)[]){const results=await Promise.allSettled(keys.filter((key):key is string=>Boolean(key)).map(key=>env.PROFILE_PHOTOS.delete(key)));if(results.some(r=>r.status==='rejected'))console.error("TUNU profile photo cleanup failed");}
const fallback = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d9c9e8"/><stop offset="1" stop-color="#f1c8bb"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><circle cx="450" cy="535" r="118" fill="#fff" fill-opacity=".75"/><path d="M420 510v-34c0-45 60-45 60 0v34" fill="none" stroke="#7650a8" stroke-width="22" stroke-linecap="round"/><rect x="390" y="505" width="120" height="105" rx="24" fill="#7650a8"/><circle cx="450" cy="552" r="13" fill="#fff"/><text x="450" y="720" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#2e2030">Photo private</text></svg>`;
export async function saveProfilePhoto(env:CloudflareEnv,userId:string,form:FormData,replaceId?:string){
 await requireSettingsMember(env,userId);
 if([...form.keys()].some(key=>!['photo','privatePreview'].includes(key))||form.getAll('photo').length!==1||form.getAll('privatePreview').length>1)throw new ProfileSettingsError("Choose one photo.");
 const previous=replaceId?await owned(env,userId,replaceId):null;
 const stats=await env.DB.prepare("SELECT COUNT(*) count,MAX(CASE WHEN is_primary=1 THEN visibility END) visibility FROM profile_photos WHERE user_id=?").bind(userId).first<{count:number;visibility:string|null}>();
 if(!previous&&Number(stats?.count)>=6)throw new ProfileSettingsError("You can add up to 6 profile photos.");
 const file=form.get('photo'),preview=form.get('privatePreview');
 if(!(file instanceof File))throw new ProfileSettingsError("Choose a profile photo.");
 if(!ALLOWED_IMAGE_TYPES.has(file.type))throw new ProfileSettingsError("Use a JPG, PNG or WebP photo.");
 if(file.size<=0||file.size>8*1024*1024)throw new ProfileSettingsError("Profile photos must be under 8 MB.");
 const bytes=await file.arrayBuffer();if(!imageMimeMatchesBytes(file.type,bytes))throw new ProfileSettingsError("That file is not a valid JPG, PNG or WebP image.");
 const previewBytes=preview instanceof File&&preview.type==='image/jpeg'&&preview.size>0&&preview.size<=2*1024*1024?await preview.arrayBuffer():null;
 const validPreview=Boolean(previewBytes&&imageMimeMatchesBytes('image/jpeg',previewBytes));
 const photoId=previous?.id??crypto.randomUUID(),assetId=crypto.randomUUID(),extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
 const originalKey=`profiles/${userId}/${assetId}.${extension}`,previewKey=`profiles/${userId}/${assetId}-private.${validPreview?'jpg':'svg'}`;
 let committed=false;
 try {
  const writes=await Promise.allSettled([env.PROFILE_PHOTOS.put(originalKey,bytes,{httpMetadata:{contentType:file.type}}),env.PROFILE_PHOTOS.put(previewKey,validPreview?previewBytes!:fallback,{httpMetadata:{contentType:validPreview?'image/jpeg':'image/svg+xml'}})]);
  const failure=writes.find(r=>r.status==='rejected');if(failure?.status==='rejected')throw failure.reason;
  await requireSettingsMember(env,userId);
  const result=previous?await env.DB.prepare("UPDATE profile_photos SET r2_key=?,blurred_r2_key=?,thumbnail_r2_key=NULL,moderation_status='pending' WHERE id=? AND user_id=? AND r2_key=?").bind(originalKey,previewKey,photoId,userId,previous.r2_key).run():await env.DB.prepare(`INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,position,is_primary,moderation_status,created_at)
   SELECT ?,?,?,?, COALESCE((SELECT visibility FROM profile_photos WHERE user_id=? AND is_primary=1 LIMIT 1),'public'),COALESCE(MAX(position),-1)+1,CASE WHEN MAX(is_primary)=1 THEN 0 ELSE 1 END,'pending',? FROM profile_photos WHERE user_id=? HAVING COUNT(*)<6`).bind(photoId,userId,originalKey,previewKey,userId,Math.floor(Date.now()/1000),userId).run();
  if(!result.meta.changes)throw new ProfileSettingsError(previous?"Your photos changed. Refresh and try again.":"You can add up to 6 profile photos.",409);
  committed=true;
 } finally {if(!committed)await cleanup(env,[originalKey,previewKey]);}
 if(previous)await cleanup(env,[previous.r2_key,previous.blurred_r2_key,previous.thumbnail_r2_key]);
 return {photoId};
}
export async function patchProfilePhoto(env:CloudflareEnv,userId:string,id:string,input:unknown){
 await requireSettingsMember(env,userId);await owned(env,userId,id);
 const parsed=photoPatchSchema.safeParse(input);if(!parsed.success)throw new ProfileSettingsError("Choose a valid photo privacy or main photo setting.");
 const statements:ReturnType<typeof env.DB.prepare>[]=[];
 if(parsed.data.visibility)statements.push(env.DB.prepare("UPDATE profile_photos SET visibility=? WHERE id=? AND user_id=?").bind(parsed.data.visibility,id,userId));
 if(parsed.data.makePrimary){statements.push(env.DB.prepare("UPDATE profile_photos SET is_primary=0 WHERE user_id=?").bind(userId),env.DB.prepare("UPDATE profile_photos SET is_primary=1 WHERE id=? AND user_id=?").bind(id,userId));}
 await env.DB.batch(statements);
}
export async function reorderProfilePhotos(env:CloudflareEnv,userId:string,input:unknown){
 await requireSettingsMember(env,userId);const parsed=photoOrderSchema.safeParse(input);if(!parsed.success)throw new ProfileSettingsError("Choose a valid photo order without duplicates.");
 const ownedPhotos=(await env.DB.prepare("SELECT id FROM profile_photos WHERE user_id=?").bind(userId).all<{id:string}>()).results;
 const ids=parsed.data.photoIds;if(ownedPhotos.length!==ids.length||ids.some(id=>!ownedPhotos.some(p=>p.id===id)))throw new ProfileSettingsError("Photo order does not match your profile photos.");
 await env.DB.batch(ids.map((id,index)=>env.DB.prepare("UPDATE profile_photos SET position=?,is_primary=? WHERE id=? AND user_id=?").bind(index,index===0?1:0,id,userId)));
}
export async function removeProfilePhoto(env:CloudflareEnv,userId:string,id:string){
 await requireSettingsMember(env,userId);const photo=await owned(env,userId,id);
 const results=await env.DB.batch([env.DB.prepare("DELETE FROM profile_photos WHERE id=? AND user_id=? AND r2_key=? AND (SELECT COUNT(*) FROM profile_photos WHERE user_id=?)>1").bind(id,userId,photo.r2_key,userId),env.DB.prepare("UPDATE profile_photos SET is_primary=1 WHERE user_id=? AND id=(SELECT id FROM profile_photos WHERE user_id=? ORDER BY position,created_at,id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM profile_photos WHERE user_id=? AND is_primary=1)").bind(userId,userId,userId)]);
 if(!results[0].meta.changes){
  const count=await env.DB.prepare("SELECT COUNT(*) count FROM profile_photos WHERE user_id=?").bind(userId).first<{count:number}>();
  throw new ProfileSettingsError(Number(count?.count)<=1?"Keep at least one profile photo.":"Your photos changed. Refresh and try again.",Number(count?.count)<=1?400:409);
 }
 await cleanup(env,[photo.r2_key,photo.blurred_r2_key,photo.thumbnail_r2_key]);
}
