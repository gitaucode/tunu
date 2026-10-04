import { profileSettingsResponse } from "@/lib/services/profile-settings-response";
export const dynamic="force-dynamic";
export async function POST(request:Request) {return profileSettingsResponse(request,"photos",false);}
