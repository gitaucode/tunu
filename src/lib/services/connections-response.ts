import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import type { ConnectionKind } from "@/lib/services/connections";
import { getNativeConnections } from "@/lib/services/native-connections";
import { meetFailure } from "@/lib/services/meet-response";
export async function connectionResponse(request: Request, kind: ConnectionKind) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit") ?? "10";
  const limit = Number(rawLimit);
  if (!/^\d+$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 20 || [...params.keys()].some(key => key !== "limit" && key !== "cursor") || params.getAll("cursor").length > 1 || params.getAll("limit").length > 1)
    return apiV1Error("CONNECTIONS_INVALID", "Invalid connections request.", 400);
  try { return apiV1Success(await getNativeConnections(auth.env, auth.session.user.id, kind, params.get("cursor"), limit)); }
  catch (error) { return meetFailure(error); }
}
