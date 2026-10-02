import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { getNativeMeet } from "@/lib/services/native-meet";
import { meetFailure } from "@/lib/services/meet-response";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit") ?? "10";
  const limit = Number(rawLimit);
  if (!/^\d+$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 20 || [...params.keys()].some(key => key !== "limit" && key !== "cursor") || params.getAll("cursor").length > 1 || params.getAll("limit").length > 1) return apiV1Error("MEET_INVALID", "Invalid Meet request.", 400);
  try { return apiV1Success(await getNativeMeet(auth.env, auth.session.user.id, params.get("cursor"), limit)); }
  catch (error) { return meetFailure(error); }
}
