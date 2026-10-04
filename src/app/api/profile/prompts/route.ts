import { profileSettingsResponse } from "@/lib/services/profile-settings-response";
export const dynamic="force-dynamic";
export async function PUT(request:Request) {return profileSettingsResponse(request,"prompts",false);}
