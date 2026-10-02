import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request, rejectApiV1Mutation } from "@/lib/api-v1-request";
import { getNativeMember } from "@/lib/services/native-meet";
import { performDiscoveryAction } from "@/lib/services/discovery-action";
import { meetFailure } from "@/lib/services/meet-response";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const { id } = await context.params;
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length || id === auth.session.user.id) return apiV1Error("INTEREST_INVALID", "Invalid interest request.", 400);
  try {
    await getNativeMember(auth.env, auth.session.user.id, id);
    const response = await performDiscoveryAction(auth.env, auth.session.user.id, { targetUserId: id, action: "interest" });
    const result = await response.json() as { error?: string; alreadyInterested?: boolean };
    if (!response.ok) return apiV1Error(response.status === 429 ? "DAILY_LIMIT" : "INTEREST_UNAVAILABLE", result.error || "Interest could not be sent.", response.status);
    const member = await getNativeMember(auth.env, auth.session.user.id, id);
    return apiV1Success({ member, alreadyInterested: Boolean(result.alreadyInterested) });
  } catch (error) { return meetFailure(error); }
}
