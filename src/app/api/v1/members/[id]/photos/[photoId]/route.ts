import { apiV1Error } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { requireNativeMemberAccess } from "@/lib/services/native-meet";
import { canSeeOriginalPhoto, getPhotoAccess } from "@/lib/services/photo-access";
import { meetFailure } from "@/lib/services/meet-response";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string; photoId: string }> }) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  try {
    const { id, photoId } = await context.params;
    await requireNativeMemberAccess(auth.env, auth.session.user.id, id);
    const photo = await getPhotoAccess(auth.env, auth.session.user.id, photoId);
    if (!photo || photo.user_id !== id || !canSeeOriginalPhoto(photo.visibility, false, Boolean(photo.blocked), Boolean(photo.matched), Boolean(photo.approved))) return apiV1Error("PHOTO_UNAVAILABLE", "This photo is private or unavailable.", 404);
    const object = await auth.env.PROFILE_PHOTOS.get(photo.r2_key);
    if (!object) return apiV1Error("PHOTO_UNAVAILABLE", "This photo is unavailable.", 404);
    const headers = new Headers({ "X-Content-Type-Options": "nosniff" });
    object.writeHttpMetadata(headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Vary", "Cookie");
    return new Response(object.body, { headers });
  } catch (error) { return meetFailure(error); }
}
