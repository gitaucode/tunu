import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { ALLOWED_IMAGE_TYPES, imageMimeMatchesBytes } from "@/lib/image-upload";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_PREVIEW_SIZE = 2 * 1024 * 1024;
const MAX_PHOTOS = 6;
const MIN_PHOTOS = 2;
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData();
  const files = form.getAll("photos").filter((item): item is File => item instanceof File);
  const previews = form.getAll("privatePreviews").filter((item): item is File => item instanceof File);
  const visibility = String(form.get("visibility") || "public");

  if (files.length < MIN_PHOTOS || files.length > MAX_PHOTOS) {
    return NextResponse.json({ error: `Add between ${MIN_PHOTOS} and ${MAX_PHOTOS} profile photos.` }, { status: 400 });
  }
  if (!ALLOWED_VISIBILITY.has(visibility)) {
    return NextResponse.json({ error: "Choose a valid photo privacy setting." }, { status: 400 });
  }

  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return NextResponse.json({ error: "Use JPG, PNG or WebP photos." }, { status: 400 });
    if (file.size <= 0 || file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Each profile photo must be under 8 MB." }, { status: 400 });
    const header = await file.slice(0, 16).arrayBuffer();
    if (!imageMimeMatchesBytes(file.type, header)) {
      return NextResponse.json({ error: "One of those files is not a valid JPG, PNG or WebP image." }, { status: 400 });
    }
  }

  const env = await getCloudflareEnv();
  const appSettings = await getAppSettings(env.DB);
  const profile = await env.DB.prepare("SELECT user_id, profile_completed_at FROM profiles WHERE user_id = ?")
    .bind(session.user.id)
    .first<{ user_id: string; profile_completed_at: number | null }>();
  if (!profile) {
    return NextResponse.json({ error: "Complete your profile details first." }, { status: 400 });
  }
  if (profile.profile_completed_at) {
    return NextResponse.json({ error: "Your profile is already complete. Manage photos from your profile." }, { status: 409 });
  }

  const fallbackPreview = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d9c9e8"/><stop offset="1" stop-color="#f1c8bb"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><circle cx="450" cy="535" r="118" fill="#fff" fill-opacity=".75"/><path d="M420 510v-34c0-45 60-45 60 0v34" fill="none" stroke="#7650a8" stroke-width="22" stroke-linecap="round"/><rect x="390" y="505" width="120" height="105" rx="24" fill="#7650a8"/><circle cx="450" cy="552" r="13" fill="#fff"/><text x="450" y="720" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#2e2030">Photo private</text></svg>`;

  const uploaded: Array<{ id: string; originalKey: string; previewKey: string }> = [];
  let referralQualified = false;

  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const preview = previews[index];
      const previewLooksValid = preview instanceof File
        && preview.type === "image/jpeg"
        && preview.size > 0
        && preview.size <= MAX_PREVIEW_SIZE
        && imageMimeMatchesBytes("image/jpeg", await preview.slice(0, 16).arrayBuffer());
      const photoId = crypto.randomUUID();
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const originalKey = `profiles/${session.user.id}/${photoId}.${extension}`;
      const previewKey = previewLooksValid
        ? `profiles/${session.user.id}/${photoId}-private.jpg`
        : `profiles/${session.user.id}/${photoId}-private.svg`;
      const [bytes, previewBody] = await Promise.all([
        file.arrayBuffer(),
        previewLooksValid ? preview.arrayBuffer() : Promise.resolve(fallbackPreview),
      ]);
      await Promise.all([
        env.PROFILE_PHOTOS.put(originalKey, bytes, { httpMetadata: { contentType: file.type } }),
        env.PROFILE_PHOTOS.put(previewKey, previewBody, { httpMetadata: { contentType: previewLooksValid ? "image/jpeg" : "image/svg+xml" } }),
      ]);
      uploaded.push({ id: photoId, originalKey, previewKey });
    }

    const existing = await env.DB.prepare("SELECT r2_key, blurred_r2_key FROM profile_photos WHERE user_id = ?")
      .bind(session.user.id)
      .all<{ r2_key: string; blurred_r2_key: string }>();
    const now = Math.floor(Date.now() / 1000);
    const statements = [
      env.DB.prepare("DELETE FROM profile_photos WHERE user_id = ?").bind(session.user.id),
      ...uploaded.map((photo, index) => env.DB.prepare(`
        INSERT INTO profile_photos
          (id, user_id, r2_key, blurred_r2_key, visibility, position, is_primary, moderation_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `).bind(photo.id, session.user.id, photo.originalKey, photo.previewKey, visibility, index, index === 0 ? 1 : 0, now)),
      env.DB.prepare("UPDATE profiles SET profile_completed_at = ?, updated_at = ? WHERE user_id = ?")
        .bind(now, now, session.user.id),
    ];
    await env.DB.batch(statements);

    const referralCode = readCookie(request, "tunu_ref").trim().toUpperCase();
    if (appSettings.referralsEnabled && referralCode) {
      try {
        const inviter = await env.DB.prepare(`
          SELECT rc.user_id
          FROM referral_codes rc
          JOIN users u ON u.id = rc.user_id
          JOIN profiles p ON p.user_id = rc.user_id
          WHERE rc.code = ? COLLATE NOCASE
            AND u.status = 'active'
            AND p.profile_completed_at IS NOT NULL
          LIMIT 1
        `).bind(referralCode).first<{ user_id: string }>();
        const existingReferral = await env.DB.prepare(
          "SELECT id FROM referrals WHERE invited_user_id = ? LIMIT 1",
        ).bind(session.user.id).first<{ id: string }>();

        if (inviter?.user_id && inviter.user_id !== session.user.id && !existingReferral) {
          const rewardSeconds = appSettings.referralRewardDays * 24 * 60 * 60;
          await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO referrals (id, inviter_user_id, invited_user_id, code, status, reward_days, created_at, qualified_at)
              VALUES (?, ?, ?, ?, 'qualified', ?, ?, ?)
            `).bind(crypto.randomUUID(), inviter.user_id, session.user.id, referralCode, appSettings.referralRewardDays, now, now),
            env.DB.prepare(`
              INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
              VALUES (?, ?, 'referral', ?)
              ON CONFLICT(user_id) DO UPDATE SET
                plus_until = MAX(tunu_plus_entitlements.plus_until, ?) + ?,
                last_source = 'referral',
                updated_at = excluded.updated_at
            `).bind(inviter.user_id, now + rewardSeconds, now, now, rewardSeconds),
            env.DB.prepare(`
              INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
              VALUES (?, ?, 'referral', ?)
              ON CONFLICT(user_id) DO UPDATE SET
                plus_until = MAX(tunu_plus_entitlements.plus_until, ?) + ?,
                last_source = 'referral',
                updated_at = excluded.updated_at
            `).bind(session.user.id, now + rewardSeconds, now, now, rewardSeconds),
          ]);
          referralQualified = true;
        }
      } catch (referralError) {
        console.error("TUNU referral reward failed", referralError);
      }
    }

    await Promise.all((existing.results || []).flatMap((photo) => [
      env.PROFILE_PHOTOS.delete(photo.r2_key),
      env.PROFILE_PHOTOS.delete(photo.blurred_r2_key),
    ]));
  } catch (error) {
    await Promise.all(uploaded.flatMap((photo) => [
      env.PROFILE_PHOTOS.delete(photo.originalKey),
      env.PROFILE_PHOTOS.delete(photo.previewKey),
    ]));
    console.error("TUNU onboarding photo upload failed", error);
    return NextResponse.json({ error: "We could not save your photos. Please try again." }, { status: 500 });
  }

  await tryTrackEvent(env, {
    userId: session.user.id,
    name: "onboarding_completed",
    properties: { photoCount: uploaded.length },
    dedupeKey: `onboarding_completed:${session.user.id}`,
  });
  if (referralQualified) {
    await tryTrackEvent(env, {
      userId: session.user.id,
      name: "referral_completed",
      dedupeKey: `referral_completed:${session.user.id}`,
    });
  }

  const response = NextResponse.json({ ok: true, count: uploaded.length });
  response.cookies.set("tunu_ref", "", { path: "/", maxAge: 0 });
  return response;
}
