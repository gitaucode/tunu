import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { viewerUserId?: string; allow?: boolean };
  const viewerUserId = String(body.viewerUserId || "");
  const allow = Boolean(body.allow);
  if (!viewerUserId || viewerUserId === session.user.id) {
    return NextResponse.json({ error: "Invalid photo access request." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const match = await env.DB.prepare(`
    SELECT id FROM matches
    WHERE unmatched_at IS NULL
      AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
    LIMIT 1
  `).bind(session.user.id, viewerUserId, viewerUserId, session.user.id).first();

  if (!match) return NextResponse.json({ error: "Photo access can only be shared with an active match." }, { status: 403 });

  const privatePhoto = await env.DB.prepare(`
    SELECT id FROM profile_photos
    WHERE user_id = ? AND visibility = 'approval_required'
    LIMIT 1
  `).bind(session.user.id).first();

  if (!privatePhoto) {
    return NextResponse.json({ error: "You do not have any photos waiting for approval access." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  if (allow) {
    await env.DB.prepare(`
      INSERT INTO photo_access (owner_user_id, viewer_user_id, granted_at, revoked_at)
      VALUES (?, ?, ?, NULL)
      ON CONFLICT(owner_user_id, viewer_user_id) DO UPDATE SET
        granted_at = excluded.granted_at,
        revoked_at = NULL
    `).bind(session.user.id, viewerUserId, now).run();
  } else {
    await env.DB.prepare(`
      UPDATE photo_access SET revoked_at = ?
      WHERE owner_user_id = ? AND viewer_user_id = ? AND revoked_at IS NULL
    `).bind(now, session.user.id, viewerUserId).run();
  }

  return NextResponse.json({ ok: true, allowed: allow });
}
