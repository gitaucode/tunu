import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

async function ownedPhoto(env: Awaited<ReturnType<typeof getCloudflareEnv>>, userId: string, photoId: string) {
  return env.DB.prepare(`
    SELECT id, r2_key, blurred_r2_key, thumbnail_r2_key, visibility, is_primary, position
    FROM profile_photos
    WHERE id = ? AND user_id = ?
    LIMIT 1
  `).bind(photoId, userId).first<{
    id: string;
    r2_key: string;
    blurred_r2_key: string | null;
    thumbnail_r2_key: string | null;
    visibility: string;
    is_primary: number;
    position: number;
  }>();
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { photoId } = await params;
  const body = await request.json().catch(() => ({})) as { visibility?: string; makePrimary?: boolean };
  const env = await getCloudflareEnv();
  const photo = await ownedPhoto(env, session.user.id, photoId);
  if (!photo) return NextResponse.json({ error: "Photo not found." }, { status: 404 });

  const statements: ReturnType<typeof env.DB.prepare>[] = [];
  if (body.visibility !== undefined) {
    const visibility = String(body.visibility);
    if (!ALLOWED_VISIBILITY.has(visibility)) {
      return NextResponse.json({ error: "Choose a valid photo privacy setting." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profile_photos SET visibility = ? WHERE id = ? AND user_id = ?")
      .bind(visibility, photoId, session.user.id));
  }

  if (body.makePrimary) {
    statements.push(env.DB.prepare("UPDATE profile_photos SET is_primary = 0 WHERE user_id = ?").bind(session.user.id));
    statements.push(env.DB.prepare("UPDATE profile_photos SET is_primary = 1 WHERE id = ? AND user_id = ?").bind(photoId, session.user.id));
  }

  if (!statements.length) return NextResponse.json({ error: "No photo changes supplied." }, { status: 400 });
  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { photoId } = await params;
  const env = await getCloudflareEnv();
  const photo = await ownedPhoto(env, session.user.id, photoId);
  if (!photo) return NextResponse.json({ error: "Photo not found." }, { status: 404 });

  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM profile_photos WHERE user_id = ?")
    .bind(session.user.id)
    .first<{ count: number }>();
  if (Number(count?.count || 0) <= 1) {
    return NextResponse.json({ error: "Keep at least one profile photo." }, { status: 400 });
  }

  const replacement = photo.is_primary
    ? await env.DB.prepare(`
        SELECT id FROM profile_photos
        WHERE user_id = ? AND id <> ?
        ORDER BY position ASC, created_at ASC
        LIMIT 1
      `).bind(session.user.id, photoId).first<{ id: string }>()
    : null;

  const statements = [env.DB.prepare("DELETE FROM profile_photos WHERE id = ? AND user_id = ?").bind(photoId, session.user.id)];
  if (replacement?.id) {
    statements.push(env.DB.prepare("UPDATE profile_photos SET is_primary = 1 WHERE id = ? AND user_id = ?").bind(replacement.id, session.user.id));
  }
  await env.DB.batch(statements);

  await Promise.all([
    env.PROFILE_PHOTOS.delete(photo.r2_key),
    photo.blurred_r2_key ? env.PROFILE_PHOTOS.delete(photo.blurred_r2_key) : Promise.resolve(),
    photo.thumbnail_r2_key ? env.PROFILE_PHOTOS.delete(photo.thumbnail_r2_key) : Promise.resolve(),
  ]);

  return NextResponse.json({ ok: true });
}
