import { apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { getNativeMember } from "@/lib/services/native-meet";
import { meetFailure } from "@/lib/services/meet-response";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  try { return apiV1Success({ member: await getNativeMember(auth.env, auth.session.user.id, (await context.params).id) }); }
  catch (error) { return meetFailure(error); }
}
