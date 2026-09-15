import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { ALLOWED_IMAGE_TYPES, imageMimeMatchesBytes } from "@/lib/image-upload";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_PREVIEW_SIZE = 2 * 1024 * 1024;
const MAX_PHOTOS = 6;
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const stats = await env.DB.prepare(`
    SELECT COUNT(*) AS count, COALESCE(MAX(position), -1) AS max_position,
      MAX(CASE WHEN is_primary = 1 THEN 1 ELSE 0 END) AS has_primary,
      MAX(CASE WHEN is_primary = 1 THEN visibility ELSE NULL END) AS profile_visibility
    FROM profile_photos
    WHERE user_id = ?
  `).bind(session.user.id).first<{ count: number; max_position: number; has_primary: number; profile_visibility: string | null }>();

  if (Number(stats?.count || 0) >= MAX_PHOTOS) {
    return NextResponse.json({ error: `You can add up to ${MAX_PHOTOS} profile photos.` }, { status: 400 });
  }

  const form = await request.formData();
  const file = form.get("photo");
  const privatePreview = form.get("privatePreview");
  const inheritedVisibility = stats?.profile_visibility && ALLOWED_VISIBILITY.has(stats.profile_visibility)
    ? stats.profile_visibility
    : "public";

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

  const photoId = crypto.randomUUID();
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const originalKey = `profiles/${session.user.id}/${photoId}.${extension}`;
  const previewKey = hasValidPreview
    ? `profiles/${session.user.id}/${photoId}-private.jpg`
    : `profiles/${session.user.id}/${photoId}-private.svg`;

  const fallbackPreview = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d9c9e8"/><stop offset="1" stop-color="#f1c8bb"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><circle cx="450" cy="535" r="118" fill="#fff" fill-opacity=".75"/><path d="M420 510v-34c0-45 60-45 60 0v34" fill="none" stroke="#7650a8" stroke-width="22" stroke-linecap="round"/><rect x="390" y="505" width="120" height="105" rx="24" fill="#7650a8"/><circle cx="450" cy="552" r="13" fill="#fff"/><text x="450" y="720" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#2e2030">Photo private</text></svg>`;
  const previewBody = hasValidPreview ? previewCandidate! : fallbackPreview;

  await Promise.all([
    env.PROFILE_PHOTOS.put(originalKey, bytes, { httpMetadata: { contentType: file.type } }),
    env.PROFILE_PHOTOS.put(previewKey, previewBody, { httpMetadata: { contentType: hasValidPreview ? "image/jpeg" : "image/svg+xml" } }),
  ]);

  const now = Math.floor(Date.now() / 1000);
  const position = Number(stats?.max_position ?? -1) + 1;
  const isPrimary = Number(stats?.has_primary || 0) ? 0 : 1;
  await env.DB.prepare(`
    INSERT INTO profile_photos
      (id, user_id, r2_key, blurred_r2_key, visibility, position, is_primary, moderation_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).bind(photoId, session.user.id, originalKey, previewKey, inheritedVisibility, position, isPrimary, now).run();

  return NextResponse.json({ ok: true, photoId });
}
