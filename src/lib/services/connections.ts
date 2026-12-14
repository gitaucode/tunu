import type { CloudflareEnv } from "@/lib/cloudflare";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

export type ConnectionKind = "matches" | "received" | "sent";
export type ConnectionRow = {
  user_id: string; display_name: string; date_of_birth: string; city: string | null;
  photo_id: string | null; visibility: "public" | "after_match" | "approval_required" | null;
  created_at: number; sort_at: number; is_plus: number;
  match_id: string | null; conversation_id: string | null; has_photo_access: number;
  last_message: string | null; last_message_at: number | null;
  liked_kind: "photo" | "prompt" | null; liked_ref: string | null; intro_template: string | null;
};
// Relationships are not a discovery search: changing age/distance preferences must
// not erase existing connections. Safety and account/profile eligibility still apply.
const base = `WITH viewer AS (SELECT ? AS id), eligible AS (
  SELECT p.*, v.id AS viewer_id FROM profiles p JOIN users u ON u.id=p.user_id CROSS JOIN viewer v
  WHERE p.user_id<>v.id AND u.status='active' AND p.profile_completed_at IS NOT NULL
    AND p.is_discoverable=1 AND p.is_seeded=0
    AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=v.id AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=v.id))
    AND NOT EXISTS(SELECT 1 FROM reports r WHERE r.reporter_id=v.id AND r.reported_user_id=p.user_id)
    AND (COALESCE((SELECT incognito_mode FROM user_settings WHERE user_id=p.user_id),0)=0
      OR NOT EXISTS(SELECT 1 FROM tunu_plus_access WHERE user_id=p.user_id AND plus_until>unixepoch())
      OR EXISTS(SELECT 1 FROM likes WHERE sender_id=p.user_id AND recipient_id=v.id)
      OR EXISTS(SELECT 1 FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=v.id AND user_b_id=p.user_id) OR (user_b_id=v.id AND user_a_id=p.user_id))))
)`;
function relation(kind: ConnectionKind) {
  if (kind === "matches") return `SELECT p.*, m.id AS match_id,m.created_at AS connection_created_at,c.id AS conversation_id,
    COALESCE(c.last_message_at,m.created_at) AS sort_at,NULL AS liked_kind,NULL AS liked_ref,NULL AS intro_template FROM eligible p JOIN matches m
    ON ((m.user_a_id=p.viewer_id AND m.user_b_id=p.user_id) OR (m.user_b_id=p.viewer_id AND m.user_a_id=p.user_id))
    LEFT JOIN conversations c ON c.match_id=m.id WHERE m.unmatched_at IS NULL`;
  const sent = kind === "sent";
  return `SELECT p.*,NULL AS match_id,l.created_at AS connection_created_at,NULL AS conversation_id,l.created_at AS sort_at,l.liked_kind,l.liked_ref,
    (SELECT template_key FROM introductions i WHERE i.sender_id=l.sender_id AND i.recipient_id=l.recipient_id) AS intro_template
    FROM eligible p JOIN likes l ON ${sent ? "l.sender_id=p.viewer_id AND l.recipient_id=p.user_id" : "l.recipient_id=p.viewer_id AND l.sender_id=p.user_id"}
    WHERE NOT EXISTS(SELECT 1 FROM likes opposite WHERE ${sent ? "opposite.sender_id=p.user_id AND opposite.recipient_id=p.viewer_id" : "opposite.sender_id=p.viewer_id AND opposite.recipient_id=p.user_id"})
    AND NOT EXISTS(SELECT 1 FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=p.viewer_id AND user_b_id=p.user_id) OR (user_b_id=p.viewer_id AND user_a_id=p.user_id)))`;
}
export async function getConnectionCounts(env: CloudflareEnv, viewer: string) {
  const kinds = ["matches", "received", "sent"] as const;
  const rows = await Promise.all(kinds.map(kind => env.DB.prepare(`${base}, connections AS (${relation(kind)}) SELECT COUNT(*) AS count FROM connections`).bind(viewer).first<{ count: number }>()));
  return { matches: Number(rows[0]?.count || 0), received: Number(rows[1]?.count || 0), sent: Number(rows[2]?.count || 0) };
}
export async function getConnectionRows(env: CloudflareEnv, viewer: string, kind: ConnectionKind, limit?: number, after?: { time: number; id: string } | null) {
  // Enforce the gate here too, so every caller (including web) gets count-only data.
  if (kind === "received" && !(await getTunuPlusStatus(env, viewer)).active) return [];
  const rows = await env.DB.prepare(`${base}, connections AS (${relation(kind)})
    SELECT p.user_id,p.display_name,p.date_of_birth,p.city,pp.id AS photo_id,pp.visibility,p.connection_created_at AS created_at,p.sort_at,p.match_id,p.conversation_id,
      EXISTS(SELECT 1 FROM tunu_plus_access WHERE user_id=p.user_id AND plus_until>unixepoch()) AS is_plus,
      EXISTS(SELECT 1 FROM photo_access WHERE owner_user_id=p.viewer_id AND viewer_user_id=p.user_id AND revoked_at IS NULL) AS has_photo_access,
      (SELECT body FROM messages WHERE conversation_id=p.conversation_id AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages WHERE conversation_id=p.conversation_id AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1) AS last_message_at,
      p.liked_kind,p.liked_ref,p.intro_template
    FROM connections p LEFT JOIN profile_photos pp ON pp.user_id=p.user_id AND pp.is_primary=1
    ${after ? "WHERE p.sort_at < ? OR (p.sort_at = ? AND p.user_id > ?)" : ""}
    ORDER BY p.sort_at DESC,p.user_id ASC ${limit ? "LIMIT ?" : ""}`)
    .bind(viewer, ...(after ? [after.time, after.time, after.id] : []), ...(limit ? [limit] : [])).all<ConnectionRow>();
  return rows.results;
}
export async function canAccessConnection(env: CloudflareEnv, viewer: string, target: string) {
  // Read entitlement in the same authoritative query as the relationship.
  // A separate round trip was repeated for every member/photo request.
  const row = await env.DB.prepare(`${base} SELECT 1 FROM eligible p WHERE p.user_id=? AND (
    EXISTS(SELECT 1 FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=p.viewer_id AND user_b_id=p.user_id) OR (user_b_id=p.viewer_id AND user_a_id=p.user_id)))
    OR EXISTS(SELECT 1 FROM likes WHERE sender_id=p.viewer_id AND recipient_id=p.user_id)
    OR (EXISTS(SELECT 1 FROM tunu_plus_access WHERE user_id=p.viewer_id AND plus_until>unixepoch())
      AND EXISTS(SELECT 1 FROM likes WHERE sender_id=p.user_id AND recipient_id=p.viewer_id)))`).bind(viewer,target).first();
  return Boolean(row);
}
