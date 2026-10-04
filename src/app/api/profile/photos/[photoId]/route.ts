import { profileSettingsResponse } from "@/lib/services/profile-settings-response";
export const dynamic="force-dynamic";
export async function PUT(request:Request,context:{params:Promise<{photoId:string}>}) {return profileSettingsResponse(request,"photo",false, (await context.params).photoId);}
export async function PATCH(request:Request,context:{params:Promise<{photoId:string}>}) {return profileSettingsResponse(request,"photo",false, (await context.params).photoId);}
export async function DELETE(request:Request,context:{params:Promise<{photoId:string}>}) {return profileSettingsResponse(request,"photo",false, (await context.params).photoId);}
