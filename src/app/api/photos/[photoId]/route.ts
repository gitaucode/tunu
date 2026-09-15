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

  const photo = await env.DB.prepare(`
    SELECT
      pp.id,
      pp.user_id,
      pp.r2_key,
      pp.blurred_r2_key,
      pp.visibility,
      CASE WHEN pp.user_id = ? THEN 1 ELSE 0 END AS is_owner,
      EXISTS (
        SELECT 1
        FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = pp.user_id)
           OR (b.blocker_id = pp.user_id AND b.blocked_id = ?)
      ) AS blocked,
      EXISTS (
        SELECT 1
        FROM matches m
        WHERE m.unmatched_at IS NULL
          AND ((m.user_a_id = ? AND m.user_b_id = pp.user_id)
            OR (m.user_a_id = pp.user_id AND m.user_b_id = ?))
      ) AS matched,
      EXISTS (
        SELECT 1
        FROM photo_access pa
        WHERE pa.owner_user_id = pp.user_id
          AND pa.viewer_user_id = ?
          AND pa.revoked_at IS NULL
      ) AS approved
    FROM profile_photos pp
    WHERE pp.id = ?
    LIMIT 1
  `)
    .bind(viewerId, viewerId, viewerId, viewerId, viewerId, viewerId, photoId)
    .first<{
      id: string;
      user_id: string;
      r2_key: string;
      blurred_r2_key: string;
      visibility: "public" | "after_match" | "approval_required";
      is_owner: number;
      blocked: number;
      matched: number;
      approved: number;
    }>();

  if (!photo) return new Response("Not found", { status: 404 });

  const isOwner = Boolean(photo.is_owner);
  if (!isOwner && photo.blocked) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const matched = Boolean(photo.matched);
  const canSeeOriginal = isOwner
    || photo.visibility === "public"
    || (photo.visibility === "after_match" && matched)
    || (photo.visibility === "approval_required" && matched && Boolean(photo.approved));

  const key = canSeeOriginal ? photo.r2_key : photo.blurred_r2_key;
  const object = await env.PROFILE_PHOTOS.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  const responseHeaders = new Headers();
  object.writeHttpMetadata(responseHeaders);
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("Vary", "Cookie");
  if (object.httpEtag) responseHeaders.set("ETag", object.httpEtag);

  if (photo.visibility === "public" && canSeeOriginal) {
    responseHeaders.set("Cache-Control", "private, max-age=600, stale-while-revalidate=86400");
    if (object.httpEtag && request.headers.get("if-none-match") === object.httpEtag) {
      return new Response(null, { status: 304, headers: responseHeaders });
    }
  } else {
    responseHeaders.set("Cache-Control", "private, no-store");
  }

  return new Response(object.body, { headers: responseHeaders });
}
