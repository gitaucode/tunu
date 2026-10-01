import type { CloudflareEnv } from "@/lib/cloudflare";
import { ALLOWED_IMAGE_TYPES, imageMimeMatchesBytes } from "@/lib/image-upload";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_PREVIEW_SIZE = 2 * 1024 * 1024;
const MAX_PHOTOS = 6;
const MIN_PHOTOS = 2;
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

const FALLBACK_PREVIEW = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d9c9e8"/><stop offset="1" stop-color="#f1c8bb"/></linearGradient></defs><rect width="900" height="1200" fill="url(#g)"/><circle cx="450" cy="535" r="118" fill="#fff" fill-opacity=".75"/><path d="M420 510v-34c0-45 60-45 60 0v34" fill="none" stroke="#7650a8" stroke-width="22" stroke-linecap="round"/><rect x="390" y="505" width="120" height="105" rx="24" fill="#7650a8"/><circle cx="450" cy="552" r="13" fill="#fff"/><text x="450" y="720" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#2e2030">Photo private</text></svg>`;

export type OnboardingPhotoUploadResult =
  | {
      ok: true;
      count: number;
      photoIds: string[];
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

function fail(
  code: string,
  error: string,
  status = 400,
): OnboardingPhotoUploadResult {
  return { ok: false, code, error, status };
}

export async function saveOnboardingPhotos(
  env: CloudflareEnv,
  userId: string,
  input: {
    photos: File[];
    privatePreviews: File[];
    visibility?: string;
  },
): Promise<OnboardingPhotoUploadResult> {
  const photos = input.photos;
  const previews = input.privatePreviews;
  const visibility = String(input.visibility || "public");

  if (photos.length < MIN_PHOTOS || photos.length > MAX_PHOTOS) {
    return fail(
      "ONBOARDING_PHOTO_COUNT_INVALID",
      `Add between ${MIN_PHOTOS} and ${MAX_PHOTOS} profile photos.`,
    );
  }

  if (!ALLOWED_VISIBILITY.has(visibility)) {
    return fail(
      "ONBOARDING_PHOTO_VISIBILITY_INVALID",
      "Choose a valid photo privacy setting.",
    );
  }

  for (const file of photos) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return fail(
        "ONBOARDING_PHOTO_TYPE_INVALID",
        "Use JPG, PNG or WebP photos.",
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      return fail(
        "ONBOARDING_PHOTO_SIZE_INVALID",
        "Each profile photo must be under 8 MB.",
      );
    }

    const header = await file.slice(0, 16).arrayBuffer();
    if (!imageMimeMatchesBytes(file.type, header)) {
      return fail(
        "ONBOARDING_PHOTO_CONTENT_INVALID",
        "One of those files is not a valid JPG, PNG or WebP image.",
      );
    }
  }

  const profile = await env.DB.prepare(
    "SELECT user_id, profile_completed_at FROM profiles WHERE user_id = ?",
  ).bind(userId).first<{ user_id: string; profile_completed_at: number | null }>();

  if (!profile) {
    return fail(
      "ONBOARDING_PROFILE_REQUIRED",
      "Complete your profile details first.",
    );
  }

  if (profile.profile_completed_at) {
    return fail(
      "ONBOARDING_ALREADY_COMPLETE",
      "Your profile is already complete. Manage photos from your profile.",
      409,
    );
  }

  const uploaded: Array<{
    id: string;
    originalKey: string;
    previewKey: string;
  }> = [];
  let committed = false;

  try {
    for (let index = 0; index < photos.length; index += 1) {
      const file = photos[index];
      const preview = previews[index];

      const previewLooksValid =
        preview instanceof File &&
        preview.type === "image/jpeg" &&
        preview.size > 0 &&
        preview.size <= MAX_PREVIEW_SIZE &&
        imageMimeMatchesBytes(
          "image/jpeg",
          await preview.slice(0, 16).arrayBuffer(),
        );

      const photoId = crypto.randomUUID();
      const extension =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : "jpg";

      const originalKey = `profiles/${userId}/${photoId}.${extension}`;
      const previewKey = previewLooksValid
        ? `profiles/${userId}/${photoId}-private.jpg`
        : `profiles/${userId}/${photoId}-private.svg`;

      const [bytes, previewBody] = await Promise.all([
        file.arrayBuffer(),
        previewLooksValid
          ? preview.arrayBuffer()
          : Promise.resolve(FALLBACK_PREVIEW),
      ]);

      uploaded.push({ id: photoId, originalKey, previewKey });
      const writes = await Promise.allSettled([
        env.PROFILE_PHOTOS.put(originalKey, bytes, {
          httpMetadata: { contentType: file.type },
        }),
        env.PROFILE_PHOTOS.put(previewKey, previewBody, {
          httpMetadata: {
            contentType: previewLooksValid ? "image/jpeg" : "image/svg+xml",
          },
        }),
      ]);
      const failedWrite = writes.find((write) => write.status === "rejected");
      if (failedWrite?.status === "rejected") throw failedWrite.reason;

    }

    const existing = await env.DB.prepare(
      "SELECT r2_key, blurred_r2_key FROM profile_photos WHERE user_id = ?",
    ).bind(userId).all<{ r2_key: string; blurred_r2_key: string }>();

    const now = Math.floor(Date.now() / 1000);
    const statements = [
      env.DB.prepare("DELETE FROM profile_photos WHERE user_id = ?").bind(userId),
      ...uploaded.map((photo, index) =>
        env.DB.prepare(`
          INSERT INTO profile_photos
            (id, user_id, r2_key, blurred_r2_key, visibility, position, is_primary, moderation_status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        `).bind(
          photo.id,
          userId,
          photo.originalKey,
          photo.previewKey,
          visibility,
          index,
          index === 0 ? 1 : 0,
          now,
        ),
      ),
      env.DB.prepare(
        "UPDATE profiles SET updated_at = ? WHERE user_id = ?",
      ).bind(now, userId),
    ];

    await env.DB.batch(statements);
    committed = true;

    const cleanup = await Promise.allSettled(
      (existing.results || []).flatMap((photo) => [
        env.PROFILE_PHOTOS.delete(photo.r2_key),
        env.PROFILE_PHOTOS.delete(photo.blurred_r2_key),
      ]),
    );
    if (cleanup.some((result) => result.status === "rejected")) console.error("TUNU old onboarding photo cleanup failed");
  } catch (error) {
    if (!committed) await Promise.allSettled(
      uploaded.flatMap((photo) => [
        env.PROFILE_PHOTOS.delete(photo.originalKey),
        env.PROFILE_PHOTOS.delete(photo.previewKey),
      ]),
    );

    console.error("TUNU onboarding photo upload failed", error);

    return fail(
      "ONBOARDING_PHOTO_UPLOAD_FAILED",
      "We could not save your photos. Please try again.",
      500,
    );
  }

  return {
    ok: true,
    count: uploaded.length,
    photoIds: uploaded.map((photo) => photo.id),
  };
}
