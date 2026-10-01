import { apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { getCurrentUserResponse } from "@/lib/services/current-user-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  return apiV1Success(await getCurrentUserResponse(auth.env, auth.session));
}
