import { NextResponse } from "next/server";
import { apiV1Error,apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request,rejectApiV1Mutation } from "@/lib/api-v1-request";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import { getPhotoApprovals,updatePhotoApproval } from "@/lib/services/photo-approvals";
import { MeetError } from "@/lib/services/native-meet";
export async function photoApprovalsResponse(request:Request,native=true){
 const reject=native?rejectApiV1Mutation(request):rejectCrossSiteMutation(request);if(reject)return reject;
 const auth=native?await authenticateApiV1Request(request):await(async()=>{const session=await(await getAuth()).api.getSession({headers:request.headers});return session?{ok:true as const,session,env:await getCloudflareEnv()}:{ok:false as const,response:NextResponse.json({error:'Unauthorized'},{status:401})};})();
 if(!auth.ok)return auth.response;
 try{
  const params=new URL(request.url).searchParams;
  if(request.method==='GET'){
   const raw=params.get('limit')??'10',limit=Number(raw);
   if(!/^\d+$/.test(raw)||limit<1||limit>20||[...params.keys()].some(k=>!['limit','cursor'].includes(k))||params.getAll('limit').length>1||params.getAll('cursor').length>1)throw new MeetError('APPROVAL_INVALID','Invalid photo access request.',400);
   return apiV1Success(await getPhotoApprovals(auth.env,auth.session.user.id,params.get('cursor'),limit));
  }
  if(params.size)throw new MeetError('APPROVAL_INVALID','Invalid photo access request.',400);
  const result=await updatePhotoApproval(auth.env,auth.session.user.id,await request.json().catch(()=>null));
  return native?apiV1Success(result):NextResponse.json({ok:true,allowed:result.allowed},{headers:{'Cache-Control':'no-store'}});
 }catch(error){const known=error instanceof MeetError,message=known?error.message:'Could not update photo access. Please try again.',status=known?error.status:503;if(!known)console.error('TUNU photo approval failed',error);return native?apiV1Error(known?error.code:'APPROVAL_FAILED',message,status):NextResponse.json({error:message},{status});}
}
