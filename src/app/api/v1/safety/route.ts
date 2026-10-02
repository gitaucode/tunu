import { apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { SAFETY_REASONS } from "@/lib/safety-reasons";
export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  return apiV1Success({ reasons: SAFETY_REASONS, maxDetails: 1000, requestId: crypto.randomUUID() });
}
