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

  const photo = await env.DB.prepare(`
    SELECT id, user_id, r2_key, blurred_r2_key, visibility
    FROM profile_photos
    WHERE id = ?
    LIMIT 1
  `)
    .bind(photoId)
    .first<{
      id: string;
      user_id: string;
      r2_key: string;
      blurred_r2_key: string;
      visibility: "public" | "after_match" | "approval_required";
    }>();

  if (!photo) return new Response("Not found", { status: 404 });

  const viewerId = session.user.id;
  const isOwner = viewerId === photo.user_id;
  if (!isOwner) {
    const blocked = await env.DB.prepare(
      "SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1",
    ).bind(viewerId, photo.user_id, photo.user_id, viewerId).first();
    if (blocked) return new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  let canSeeOriginal = isOwner || photo.visibility === "public";

  if (!canSeeOriginal && photo.visibility === "after_match") {
    const match = await env.DB.prepare(`
      SELECT id
      FROM matches
      WHERE unmatched_at IS NULL
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
      LIMIT 1
    `)
      .bind(viewerId, photo.user_id, photo.user_id, viewerId)
      .first();
    canSeeOriginal = Boolean(match);
  }

  if (!canSeeOriginal && photo.visibility === "approval_required") {
    const access = await env.DB.prepare(`
      SELECT 1
      FROM photo_access pa
      WHERE pa.owner_user_id = ?
        AND pa.viewer_user_id = ?
        AND pa.revoked_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM matches m
          WHERE m.unmatched_at IS NULL
            AND ((m.user_a_id = ? AND m.user_b_id = ?) OR (m.user_a_id = ? AND m.user_b_id = ?))
        )
      LIMIT 1
    `)
      .bind(photo.user_id, viewerId, viewerId, photo.user_id, photo.user_id, viewerId)
      .first();
    canSeeOriginal = Boolean(access);
  }

  const key = canSeeOriginal ? photo.r2_key : photo.blurred_r2_key;
  const object = await env.PROFILE_PHOTOS.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  const responseHeaders = new Headers();
  object.writeHttpMetadata(responseHeaders);
  responseHeaders.set("Cache-Control", "private, no-store");
  responseHeaders.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body, { headers: responseHeaders });
}
