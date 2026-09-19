import { NextResponse } from "next/server";
import { getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import { getCloudflareEnv } from "@/lib/cloudflare";
import {
  PRODUCT_SETTING_KEYS,
  getProductSettings,
  serializeProductSetting,
  validateProductSettings,
  type ProductSettings,
} from "@/lib/product-settings";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  if (!isAdminHostRequest(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, request.headers, env);
  if (!access.ok || access.identity.role !== "admin") {
    return NextResponse.json({ error: "Only TUNU admins can change product settings." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as {
    settings?: Partial<ProductSettings>;
    note?: string;
  };
  const note = String(body.note || "").trim();
  if (note.length > 500) {
    return NextResponse.json({ error: "Change note must be under 500 characters." }, { status: 400 });
  }

  const current = await getProductSettings(env.DB);
  let next: ProductSettings;
  try {
    next = validateProductSettings({ ...current, ...(body.settings || {}) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid product settings." },
      { status: 400 },
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const statements = Object.entries(PRODUCT_SETTING_KEYS).map(([property, key]) =>
    env.DB.prepare(`
      INSERT INTO app_settings (key, value, updated_at, updated_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).bind(
      key,
      serializeProductSetting(property as keyof typeof PRODUCT_SETTING_KEYS, next),
      now,
      access.identity.email,
    ),
  );

  statements.push(
    env.DB.prepare(`
      INSERT INTO moderation_actions
        (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
      VALUES (?, NULL, ?, NULL, NULL, 'product_settings_update', ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      access.identity.email,
      note || null,
      JSON.stringify({ settings: next }),
      now,
    ),
  );

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true, settings: await getProductSettings(env.DB) });
}
