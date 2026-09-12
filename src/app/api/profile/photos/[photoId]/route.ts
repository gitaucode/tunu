import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { ALLOWED_IMAGE_TYPES, imageMimeMatchesBytes } from "@/lib/image-upload";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_PREVIEW_SIZE = 2 * 1024 * 1024;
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

const fallbackPreview = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d9c9e8"/><stop offset="1" stop-color="#f1c8bb"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><circle cx="450" cy="535" r="118" fill="#fff" fill-opacity=".75"/><path d="M420 510v-34c0-45 60-45 60 0v34" fill="none" stroke="#7650a8" stroke-width="22" stroke-linecap="round"/><rect x="390" y="505" width="120" height="105" rx="24" fill="#7650a8"/><circle cx="450" cy="552" r="13" fill="#fff"/><text x="450" y="720" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#2e2030">Photo private</text></svg>`;

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { photoId } = await params;
  const env = await getCloudflareEnv();
  const photo = await ownedPhoto(env, session.user.id, photoId);
  if (!photo) return NextResponse.json({ error: "Photo not found." }, { status: 404 });

  const form = await request.formData();
  const file = form.get("photo");
  const privatePreview = form.get("privatePreview");

  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a profile photo." }, { status: 400 });
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) return NextResponse.json({ error: "Use a JPG, PNG or WebP photo." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Profile photos must be under 8 MB." }, { status: 400 });

  const bytes = await file.arrayBuffer();
  if (!imageMimeMatchesBytes(file.type, bytes)) {
    return NextResponse.json({ error: "That file does not appear to be a valid JPG, PNG or WebP image." }, { status: 400 });
  }

  const previewCandidate = privatePreview instanceof File
    && privatePreview.type === "image/jpeg"
    && privatePreview.size > 0
    && privatePreview.size <= MAX_PREVIEW_SIZE
    ? await privatePreview.arrayBuffer()
    : null;
  const hasValidPreview = Boolean(previewCandidate && imageMimeMatchesBytes("image/jpeg", previewCandidate));

  const previewKey = photo.blurred_r2_key || `profiles/${session.user.id}/${photoId}-private.${hasValidPreview ? "jpg" : "svg"}`;
  const previewBody = hasValidPreview ? previewCandidate! : fallbackPreview;

  await Promise.all([
    env.PROFILE_PHOTOS.put(photo.r2_key, bytes, { httpMetadata: { contentType: file.type } }),
    env.PROFILE_PHOTOS.put(previewKey, previewBody, { httpMetadata: { contentType: hasValidPreview ? "image/jpeg" : "image/svg+xml" } }),
    photo.thumbnail_r2_key ? env.PROFILE_PHOTOS.delete(photo.thumbnail_r2_key) : Promise.resolve(),
  ]);

  await env.DB.prepare(`
    UPDATE profile_photos
    SET blurred_r2_key = ?, thumbnail_r2_key = NULL, moderation_status = 'pending'
    WHERE id = ? AND user_id = ?
  `).bind(previewKey, photoId, session.user.id).run();

  return NextResponse.json({ ok: true });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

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
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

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
