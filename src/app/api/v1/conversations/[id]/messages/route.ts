import { messagingResponse } from "@/lib/services/messaging-response";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,context:Context){return messagingResponse(request,'messages',(await context.params).id);}
export async function POST(request:Request,context:Context){return messagingResponse(request,'messages',(await context.params).id);}
export async function PATCH(request:Request,context:Context){return messagingResponse(request,'messages',(await context.params).id);}
