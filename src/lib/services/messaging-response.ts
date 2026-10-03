import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request, rejectApiV1Mutation } from "@/lib/api-v1-request";
import { markConversationRead, messagingId, MessagingError, requireConversation, resolveConversation, sendTextMessage } from "@/lib/services/messaging";
import { nativeConversations, nativeMessages, publicMessage } from "@/lib/services/native-messaging";
import { canSeeOriginalPhoto, getPhotoAccess } from "@/lib/services/photo-access";
import { z } from "zod";
function failure(error:unknown) {
  if (error instanceof MessagingError) return apiV1Error(error.code,error.message,error.status);
  console.error("TUNU messaging request failed",error);
  return apiV1Error("MESSAGING_UNAVAILABLE","Messages could not load or send. Please try again.",503);
}
export async function messagingResponse(request:Request,action:'list'|'messages'|'resolve'|'photo',id?:string) {
  const rejected=rejectApiV1Mutation(request); if(rejected)return rejected;
  const auth=await authenticateApiV1Request(request);if(!auth.ok)return auth.response;
  const {env,session:{user:{id:viewer}}}=auth;
  try {
    const params=new URL(request.url).searchParams;
    if (action==='resolve') {
      if(params.size)throw new MessagingError('REQUEST_INVALID','Invalid conversation request.',400);
      return apiV1Success({conversationId:(await resolveConversation(env,viewer,id!)).id});
    }
    if (action==='photo') {
      const row=await requireConversation(env,viewer,id!);
      const photo=row.photo_id?await getPhotoAccess(env,viewer,row.photo_id):null;
      if (!photo || photo.user_id!==row.recipient_id || !canSeeOriginalPhoto(photo.visibility,false,Boolean(photo.blocked),Boolean(photo.matched),Boolean(photo.approved))) return apiV1Error('PHOTO_UNAVAILABLE','This photo is private or unavailable.',404);
      const object=await env.PROFILE_PHOTOS.get(photo.r2_key);
      if (!object)return apiV1Error('PHOTO_UNAVAILABLE','This photo is unavailable.',404);
      const headers=new Headers({'X-Content-Type-Options':'nosniff'});object.writeHttpMetadata(headers);headers.set('Cache-Control','private, no-store');headers.set('Vary','Cookie');
      return new Response(object.body,{headers});
    }
    if(request.method==='GET') {
      const raw=params.get('limit')??(action==='list'?'20':'40'),limit=Number(raw);
      if(!/^\d+$/.test(raw)||limit<1||limit>(action==='list'?20:50)||[...params.keys()].some(key=>!['limit','cursor'].includes(key))||params.getAll('limit').length>1||params.getAll('cursor').length>1)throw new MessagingError('REQUEST_INVALID','Invalid messages request.',400);
      return apiV1Success(action==='list'?await nativeConversations(env,viewer,params.get('cursor'),limit):await nativeMessages(env,viewer,id!,params.get('cursor'),limit));
    }
    if(params.size)throw new MessagingError('REQUEST_INVALID','Invalid messages request.',400);
    const body=await request.json().catch(()=>null);
    if(request.method==='POST')return apiV1Success({message:publicMessage(await sendTextMessage(env,viewer,id!,body),viewer),requestId:crypto.randomUUID()});
    const parsed=z.object({throughMessageId:messagingId}).strict().safeParse(body);
    if(!parsed.success)throw new MessagingError('REQUEST_INVALID','Choose the latest displayed message.',400);
    await markConversationRead(env,viewer,id!,parsed.data.throughMessageId);return apiV1Success({ok:true});
  } catch(error){return failure(error);}
}
