import { z } from "zod";
import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request, rejectApiV1Mutation } from "@/lib/api-v1-request";
import { performSafetyAction } from "@/lib/services/safety";
const schema = z.object({}).strict();
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const mutation = rejectApiV1Mutation(request);
  if (mutation) return mutation;
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiV1Error("SAFETY_INVALID", "Invalid block request. Please try again.", 400);
  const { id } = await context.params;
  const response = await performSafetyAction(auth.env, auth.session.user.id, { ...parsed.data, targetUserId: id, action: "block" });
  const result = await response.json() as { error?: string };
  return response.ok ? apiV1Success(result) : apiV1Error("SAFETY_UNAVAILABLE", result.error || "Please try again.", response.status);
}
