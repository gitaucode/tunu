import { apiV1Error } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import { requireNativeMemberAccess } from "@/lib/services/native-meet";
import { canSeeOriginalPhoto, getPhotoAccess } from "@/lib/services/photo-access";
import { meetFailure } from "@/lib/services/meet-response";
import { photoTiming } from '@/lib/photo-timing';
import { getNativePhotoObject } from '@/lib/native-photo-cache';
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string; photoId: string }> }) {
  const timing = photoTiming(request, 'original');
  const auth = await authenticateApiV1Request(request);
  timing.mark('auth');
  if (!auth.ok) return auth.response;
  try {
    const { id, photoId } = await context.params;
    await requireNativeMemberAccess(auth.env, auth.session.user.id, id);
    timing.mark('member');
    const photo = await getPhotoAccess(auth.env, auth.session.user.id, photoId);
    timing.mark('photo');
    if (!photo || photo.user_id !== id || !canSeeOriginalPhoto(photo.visibility, false, Boolean(photo.blocked), Boolean(photo.matched), Boolean(photo.approved))) return apiV1Error("PHOTO_UNAVAILABLE", "This photo is private or unavailable.", 404);
    const object = await getNativePhotoObject(auth.env, photo.r2_key, photo.visibility === 'public' ? 'public' : 'private');
    timing.mark('storage');
    if (!object) return apiV1Error("PHOTO_UNAVAILABLE", "This photo is unavailable.", 404);
    const headers = new Headers({ "X-Content-Type-Options": "nosniff" });
    object.writeHttpMetadata(headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Vary", "Cookie");
    timing.ready(headers, object.size, object.cacheStatus);
    return new Response(object.body, { headers });
  } catch (error) { return meetFailure(error); }
}
