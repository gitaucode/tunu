import type { CloudflareEnv } from "@/lib/cloudflare";
export type PhotoVisibility = "public" | "after_match" | "approval_required";
export function canSeeOriginalPhoto(visibility: PhotoVisibility, owner: boolean, blocked: boolean, matched: boolean, approved: boolean) {
  return owner || (!blocked && (visibility === "public" || (visibility === "after_match" && matched) || (visibility === "approval_required" && matched && approved)));
}
export async function getPhotoAccess(env: CloudflareEnv, viewerId: string, photoId: string) {
  return await env.DB.prepare(`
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

}
