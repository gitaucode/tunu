import { connectionResponse } from "@/lib/services/connections-response";
export const dynamic = "force-dynamic";
export async function GET(request: Request) { return connectionResponse(request, "received"); }
