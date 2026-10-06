import { apiV1Error,apiV1Success } from '@/lib/api-v1';
import { authenticateApiV1Request,rejectApiV1Mutation } from '@/lib/api-v1-request';
import { MeetError,memberIdSchema,requireMeetViewer } from '@/lib/services/native-meet';
import { registerPushDevice,unregisterPushDevice } from '@/lib/services/push-registration';
import { getNotificationPreferences,saveNotificationPreferences } from '@/lib/services/notification-preferences';
import { requireConversation,MessagingError } from '@/lib/services/messaging';
import { notificationEligible,checkExpoReceipts } from '@/lib/services/native-push';
import type { TunuNotificationType } from '@/lib/notifications';

export async function nativeNotificationsResponse(request:Request,kind:'devices'|'preferences'|'open',notificationId?:string){
  const reject=rejectApiV1Mutation(request);if(reject)return reject;
  const auth=await authenticateApiV1Request(request);if(!auth.ok)return auth.response;
  const {env,session}=auth,userId=session.user.id;
  try{
    if(new URL(request.url).searchParams.size)throw new MeetError('PUSH_INVALID','Invalid notification request.',400);
    if(kind==='devices'){
      const body=await request.json().catch(()=>null);
      if(request.method==='DELETE')return apiV1Success(await unregisterPushDevice(env,userId,session.session.id,body));
      const result=await registerPushDevice(env,userId,session.session.id,body);
      // Bound to this request, no unresolved background work or public maintenance endpoint.
      await checkExpoReceipts(env).catch(()=>{});
      return apiV1Success(result);
    }
    await requireMeetViewer(env,userId);
    if(kind==='preferences')return apiV1Success(request.method==='GET'?await getNotificationPreferences(env,userId):await saveNotificationPreferences(env,userId,await request.json().catch(()=>null)));
    if(!memberIdSchema.safeParse(notificationId).success)throw new MeetError('PUSH_INVALID','Invalid notification.',400);
    const row=await env.DB.prepare('SELECT type,payload_json FROM notifications WHERE id=? AND user_id=?').bind(notificationId,userId).first<{type:TunuNotificationType;payload_json:string}>();
    // Same fallback for missing, other-owner or stale targets; disclose no identity.
    let target:{kind:'matches'|'received'|'conversation';id?:string}={kind:'matches'};
    if(row){
      const payload=JSON.parse(row.payload_json) as Record<string,unknown>;
      if(await notificationEligible(env,userId,row.type,payload)){
        if(row.type==='like'||row.type==='introduction')target={kind:'received'};
        if(row.type==='message'&&typeof payload.conversationId==='string'){
          try{await requireConversation(env,userId,payload.conversationId);target={kind:'conversation',id:payload.conversationId};}catch(e){if(!(e instanceof MessagingError))throw e;}
        }
      }
      await env.DB.prepare('UPDATE notifications SET read_at=COALESCE(read_at,unixepoch()) WHERE id=? AND user_id=?').bind(notificationId,userId).run();
    }
    return apiV1Success({ownerId:userId,target});
  }catch(e){const known=e instanceof MeetError;return apiV1Error(known?e.code:'PUSH_UNAVAILABLE',known?e.message:'Could not update notifications. Please try again.',known?e.status:503);}
}
