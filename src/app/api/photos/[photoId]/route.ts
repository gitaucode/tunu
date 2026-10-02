import { canSeeOriginalPhoto, getPhotoAccess } from "@/lib/services/photo-access";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const { photoId } = await params;
  const env = await getCloudflareEnv();
  const viewerId = session.user.id;

  const photo = await getPhotoAccess(env, viewerId, photoId);

  if (!photo) return new Response("Not found", { status: 404 });

  const isOwner = Boolean(photo.is_owner);
  if (!isOwner && photo.blocked) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const canSeeOriginal = canSeeOriginalPhoto(photo.visibility, isOwner, Boolean(photo.blocked), Boolean(photo.matched), Boolean(photo.approved));

  const key = canSeeOriginal ? photo.r2_key : photo.blurred_r2_key;
  const object = await env.PROFILE_PHOTOS.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  const responseHeaders = new Headers();
  object.writeHttpMetadata(responseHeaders);
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("Vary", "Cookie");
  if (object.httpEtag) responseHeaders.set("ETag", object.httpEtag);

  if (photo.visibility === "public" && canSeeOriginal) {
    responseHeaders.set("Cache-Control", "private, max-age=60, must-revalidate");
    if (object.httpEtag && request.headers.get("if-none-match") === object.httpEtag) {
      return new Response(null, { status: 304, headers: responseHeaders });
    }
  } else {
    responseHeaders.set("Cache-Control", "private, no-store");
  }

  return new Response(object.body, { headers: responseHeaders });
}
