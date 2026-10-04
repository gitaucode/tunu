import { profileSettingsResponse } from "@/lib/services/profile-settings-response";
export const dynamic="force-dynamic";
export async function GET(request:Request) {return profileSettingsResponse(request,"profile",true);}
export async function PATCH(request:Request) {return profileSettingsResponse(request,"profile",true);}
