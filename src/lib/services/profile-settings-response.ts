import { NextResponse } from "next/server";
import { apiV1Error,apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request,rejectApiV1Mutation } from "@/lib/api-v1-request";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";
import { getProfileSettings,ProfileSettingsError,updateProfile,updatePreferences,updatePrompts } from "@/lib/services/profile-settings";
import { saveProfilePhoto,patchProfilePhoto,removeProfilePhoto,reorderProfilePhotos } from "@/lib/services/profile-photos";
type Action='profile'|'preferences'|'prompts'|'photos'|'photo'|'order';
export async function profileSettingsResponse(request:Request,action:Action,native=true,id?:string){
 const rejected=native?rejectApiV1Mutation(request):rejectCrossSiteMutation(request);if(rejected)return rejected;
 const auth=native?await authenticateApiV1Request(request):await (async()=>{const session=await (await getAuth()).api.getSession({headers:request.headers});return session?{ok:true as const,session,env:await getCloudflareEnv()}:{ok:false as const,response:NextResponse.json({error:"Unauthorized"},{status:401})};})();
 if(!auth.ok)return auth.response;
 const {env,session}=auth,userId=session.user.id;
 try{
  if(new URL(request.url).searchParams.size)throw new ProfileSettingsError("Invalid settings request.");
  if(request.method==='GET')return apiV1Success(await getProfileSettings(env,session));
  let extra:{}|{photoId:string}={};
  if(action==='photos'||action==='photo'&&request.method==='PUT')extra=await saveProfilePhoto(env,userId,await request.formData().catch(()=>{throw new ProfileSettingsError("Choose a valid photo upload.");}),id);
  else if(action==='photo'&&request.method==='DELETE')await removeProfilePhoto(env,userId,id!);
  else {const body=await request.json().catch(()=>null);if(action==='profile')await updateProfile(env,userId,body);else if(action==='preferences')await updatePreferences(env,userId,body);else if(action==='prompts')await updatePrompts(env,userId,body);else if(action==='order')await reorderProfilePhotos(env,userId,body);else await patchProfilePhoto(env,userId,id!,body);}
  return native?apiV1Success({...extra,...await getProfileSettings(env,session)}):NextResponse.json({ok:true,...extra},{headers:{"Cache-Control":"no-store"}});
 }catch(error){const known=error instanceof ProfileSettingsError,message=known?error.message:"Could not save your changes. Please try again.",status=known?error.status:503;if(!known)console.error("TUNU profile settings request failed",error);return native?apiV1Error(status===403?'ACCOUNT_OR_PLUS_RESTRICTED':status===404?'PHOTO_UNAVAILABLE':'PROFILE_SETTINGS_INVALID',message,status):NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});}
}
