import { NextResponse } from "next/server";
import { getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import { BRAND_SETTING_KEYS, getBrandSettings } from "@/lib/brand-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { imageMimeMatchesBytes } from "@/lib/image-upload";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const MAX_BRAND_ASSET = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(request: Request) {
  if (!isAdminHostRequest(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, request.headers, env);
  if (!access.ok || access.identity.role !== "admin") {
    return NextResponse.json({ error: "Only TUNU admins can upload brand assets." }, { status: 403 });
  }

  const form = await request.formData();
  const asset = String(form.get("asset") || "");
  const file = form.get("file");
  if (asset !== "mark" && asset !== "wordmark") {
    return NextResponse.json({ error: "Choose a valid brand asset." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Use PNG, JPG or WebP for brand assets." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BRAND_ASSET) {
    return NextResponse.json({ error: "Brand images must be under 4 MB." }, { status: 400 });
  }

  const bytes = await file.arrayBuffer();
  if (!imageMimeMatchesBytes(file.type, bytes)) {
    return NextResponse.json({ error: "That file does not appear to be a valid image." }, { status: 400 });
  }

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key = `branding/${asset}-${crypto.randomUUID()}.${extension}`;
  const current = await getBrandSettings(env.DB);
  const previousKey = asset === "mark" ? current.markKey : current.wordmarkKey;
  const settingKey = asset === "mark" ? BRAND_SETTING_KEYS.markKey : BRAND_SETTING_KEYS.wordmarkKey;
  const now = Math.floor(Date.now() / 1000);

  await env.PROFILE_PHOTOS.put(key, bytes, {
    httpMetadata: { contentType: file.type, cacheControl: "public, max-age=300" },
  });

  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO app_settings (key, value, updated_at, updated_by)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by
      `).bind(settingKey, key, now, access.identity.email),
      env.DB.prepare(`
        INSERT INTO moderation_actions
          (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
        VALUES (?, NULL, ?, NULL, NULL, 'branding_asset_update', ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        access.identity.email,
        `Updated ${asset} brand asset`,
        JSON.stringify({ asset, key }),
        now,
      ),
    ]);
  } catch (error) {
    await env.PROFILE_PHOTOS.delete(key).catch(() => undefined);
    throw error;
  }

  if (previousKey && previousKey !== key) {
    await env.PROFILE_PHOTOS.delete(previousKey).catch(() => undefined);
  }

  return NextResponse.json({
    ok: true,
    asset,
    url: `/api/brand/${asset}?v=${now}`,
  });
}
