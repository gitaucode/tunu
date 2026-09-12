import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { photoIds?: unknown };
  if (!Array.isArray(body.photoIds) || body.photoIds.length < 1 || body.photoIds.length > 6) {
    return NextResponse.json({ error: "Choose a valid photo order." }, { status: 400 });
  }

  const photoIds = body.photoIds.map((id) => String(id));
  if (new Set(photoIds).size !== photoIds.length) {
    return NextResponse.json({ error: "Photo order contains duplicates." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const owned = await env.DB.prepare(`
    SELECT id
    FROM profile_photos
    WHERE user_id = ?
  `).bind(session.user.id).all<{ id: string }>();

  const ownedIds = new Set(owned.results.map((photo) => photo.id));
  if (owned.results.length !== photoIds.length || photoIds.some((id) => !ownedIds.has(id))) {
    return NextResponse.json({ error: "Photo order does not match your profile photos." }, { status: 400 });
  }

  const statements = photoIds.map((id, index) => env.DB.prepare(`
    UPDATE profile_photos
    SET position = ?, is_primary = ?
    WHERE id = ? AND user_id = ?
  `).bind(index, index === 0 ? 1 : 0, id, session.user.id));

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
