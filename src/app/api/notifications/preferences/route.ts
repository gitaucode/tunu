import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import { saveNotificationPreferences } from "@/lib/services/notification-preferences";
import { MeetError } from "@/lib/services/native-meet";
export async function PATCH(request: Request) {
  const reject=rejectCrossSiteMutation(request);if(reject)return reject;
  const session=await(await getAuth()).api.getSession({headers:request.headers});
  if(!session)return NextResponse.json({error:"Unauthorized"},{status:401});
  try { await saveNotificationPreferences(await getCloudflareEnv(),session.user.id,await request.json().catch(()=>null));return NextResponse.json({ok:true}); }
  catch(e){return NextResponse.json({error:e instanceof MeetError?e.message:"Notification storage is not ready yet."},{status:e instanceof MeetError?e.status:503});}
}
