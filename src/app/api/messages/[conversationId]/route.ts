import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import { markConversationRead, messageRows, MessagingError, requireConversation, sendTextMessage, setConversationTyping } from "@/lib/services/messaging";
type Context={params:Promise<{conversationId:string}>};
async function respond(request:Request,context:Context) {
  const crossSite=rejectCrossSiteMutation(request);if(crossSite)return crossSite;
  const auth=await getAuth();const session=await auth.api.getSession({headers:request.headers});
  if(!session)return NextResponse.json({error:"Unauthorized"},{status:401});
  const env=await getCloudflareEnv(),viewer=session.user.id,{conversationId:id}=await context.params;
  const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
  try {
    if(request.method==='GET') {
      const conversation=await requireConversation(env,viewer,id);
      const [messages,typing]=await Promise.all([
        messageRows(env,viewer,id),
        env.DB.prepare('SELECT 1 FROM conversation_typing WHERE conversation_id=? AND user_id=? AND expires_at>? LIMIT 1').bind(id,conversation.recipient_id,Math.floor(Date.now()/1000)).first(),
      ]);
      return json({messages,typing:Boolean(typing)});
    }
    if(request.method==='PATCH'){await markConversationRead(env,viewer,id);return json({ok:true});}
    const body=await request.json().catch(()=>null);
    if(request.method==='POST'){
      const message=await sendTextMessage(env,viewer,id,body);
      return json({ok:true,messageId:message.id,createdAt:message.created_at});
    }
    await setConversationTyping(env,viewer,id,Boolean(body && typeof body==='object' && 'typing' in body && body.typing));return json({ok:true});
  } catch(error){
    if(error instanceof MessagingError)return json({error:error.message},error.status);
    console.error('TUNU web messaging request failed',error);return json({error:'Messages could not load or send. Please try again.'},503);
  }
}
export const GET=respond;
export const POST=respond;
export const PUT=respond;
export const PATCH=respond;
