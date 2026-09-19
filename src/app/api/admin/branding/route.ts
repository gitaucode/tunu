import { NextResponse } from "next/server";
import { getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import {
  BRAND_SETTING_KEYS,
  DEFAULT_BRAND_SETTINGS,
  getBrandSettings,
  validateBrandSettings,
  type BrandSettings,
} from "@/lib/brand-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const EDITABLE_KEYS = [
  ["primary", BRAND_SETTING_KEYS.primary],
  ["accent", BRAND_SETTING_KEYS.accent],
  ["background", BRAND_SETTING_KEYS.background],
  ["surface", BRAND_SETTING_KEYS.surface],
  ["text", BRAND_SETTING_KEYS.text],
  ["secondary", BRAND_SETTING_KEYS.secondary],
  ["uiFont", BRAND_SETTING_KEYS.uiFont],
  ["headingFont", BRAND_SETTING_KEYS.headingFont],
  ["wordmarkFont", BRAND_SETTING_KEYS.wordmarkFont],
  ["wordmarkMode", BRAND_SETTING_KEYS.wordmarkMode],
  ["markEnabled", BRAND_SETTING_KEYS.markEnabled],
  ["wordmarkWeight", BRAND_SETTING_KEYS.wordmarkWeight],
  ["wordmarkColor", BRAND_SETTING_KEYS.wordmarkColor],
] as const;

async function requireAdmin(request: Request) {
  if (!isAdminHostRequest(request)) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return { error: crossSite };
  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, request.headers, env);
  if (!access.ok || access.identity.role !== "admin") {
    return { error: NextResponse.json({ error: "Only TUNU admins can change branding." }, { status: 403 }) };
  }
  return { env, access };
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const { env, access } = auth;

  const body = await request.json().catch(() => ({})) as {
    settings?: Partial<BrandSettings>;
    reset?: boolean;
    note?: string;
  };
  const note = String(body.note || "").trim();
  if (note.length > 500) {
    return NextResponse.json({ error: "Change note must be under 500 characters." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  const current = await getBrandSettings(env.DB);

  if (body.reset) {
    const keys = Object.values(BRAND_SETTING_KEYS);
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM app_settings WHERE key IN (${keys.map(() => "?").join(",")})`).bind(...keys),
      env.DB.prepare(`
        INSERT INTO moderation_actions
          (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
        VALUES (?, NULL, ?, NULL, NULL, 'branding_reset', ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        access.identity.email,
        note || "Reset TUNU branding to defaults",
        JSON.stringify({ previous: current }),
        now,
      ),
    ]);

    await Promise.all([
      current.markKey ? env.PROFILE_PHOTOS.delete(current.markKey) : Promise.resolve(),
      current.wordmarkKey ? env.PROFILE_PHOTOS.delete(current.wordmarkKey) : Promise.resolve(),
    ]).catch(() => undefined);

    return NextResponse.json({ ok: true, settings: DEFAULT_BRAND_SETTINGS });
  }

  let next: BrandSettings;
  try {
    next = validateBrandSettings({
      ...current,
      ...(body.settings || {}),
      markKey: current.markKey,
      wordmarkKey: current.wordmarkKey,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid branding settings." },
      { status: 400 },
    );
  }

  const statements = EDITABLE_KEYS.map(([property, key]) =>
    env.DB.prepare(`
      INSERT INTO app_settings (key, value, updated_at, updated_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).bind(key, String(next[property]), now, access.identity.email),
  );

  statements.push(
    env.DB.prepare(`
      INSERT INTO moderation_actions
        (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
      VALUES (?, NULL, ?, NULL, NULL, 'branding_update', ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      access.identity.email,
      note || null,
      JSON.stringify({
        primary: next.primary,
        accent: next.accent,
        background: next.background,
        surface: next.surface,
        text: next.text,
        secondary: next.secondary,
        uiFont: next.uiFont,
        headingFont: next.headingFont,
        wordmarkFont: next.wordmarkFont,
        wordmarkMode: next.wordmarkMode,
        markEnabled: next.markEnabled,
        wordmarkWeight: next.wordmarkWeight,
        wordmarkColor: next.wordmarkColor,
      }),
      now,
    ),
  );

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true, settings: next });
}
