import { profileSettingsResponse } from "@/lib/services/profile-settings-response";
export const dynamic="force-dynamic";
export async function PATCH(request:Request) {return profileSettingsResponse(request,"preferences",false);}
