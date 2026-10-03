import { messagingResponse } from "@/lib/services/messaging-response";
export const dynamic="force-dynamic";
export async function GET(request:Request,context:{params:Promise<{id:string}>}){return messagingResponse(request,'photo',(await context.params).id);}
