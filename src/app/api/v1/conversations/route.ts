import { messagingResponse } from "@/lib/services/messaging-response";
export const dynamic="force-dynamic";
export async function GET(request:Request){return messagingResponse(request,'list');}
