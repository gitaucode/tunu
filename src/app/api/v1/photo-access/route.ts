import { photoApprovalsResponse } from "@/lib/services/photo-approvals-response";
export const dynamic="force-dynamic";
export async function GET(request:Request){return photoApprovalsResponse(request);}
export async function PATCH(request:Request){return photoApprovalsResponse(request);}
