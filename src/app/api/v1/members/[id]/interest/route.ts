import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request, rejectApiV1Mutation } from "@/lib/api-v1-request";
import { getNativeMember } from "@/lib/services/native-meet";
import { performDiscoveryAction } from "@/lib/services/discovery-action";
import { meetFailure } from "@/lib/services/meet-response";
import { INTRODUCTION_TEMPLATE_KEYS } from "@/lib/introductions";
import { z } from "zod";
const interestBodySchema = z.object({
  liked: z.object({ kind: z.enum(["photo", "prompt"]), ref: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict().optional(),
  templateKey: z.enum(INTRODUCTION_TEMPLATE_KEYS as [string, ...string[]]).optional(),
}).strict();
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const { id } = await context.params;
  const parsed = interestBodySchema.safeParse(body);
  if (!body || typeof body !== "object" || Array.isArray(body) || !parsed.success || id === auth.session.user.id) return apiV1Error("INTEREST_INVALID", "Invalid interest request.", 400);
  const { liked, templateKey } = parsed.data;
  try {
    await getNativeMember(auth.env, auth.session.user.id, id);
    const response = await performDiscoveryAction(auth.env, auth.session.user.id, {
      targetUserId: id,
      action: templateKey ? "intro" : "interest",
      templateKey: templateKey as never,
      liked,
    });
    const result = await response.json() as { error?: string; alreadyInterested?: boolean };
    if (!response.ok) return apiV1Error(response.status === 429 ? "DAILY_LIMIT" : response.status === 403 && templateKey ? "INTRODUCTION_UNAVAILABLE" : "INTEREST_UNAVAILABLE", result.error || "Interest could not be sent.", response.status);
    const member = await getNativeMember(auth.env, auth.session.user.id, id);
    return apiV1Success({ member, alreadyInterested: Boolean(result.alreadyInterested) });
  } catch (error) { return meetFailure(error); }
}
