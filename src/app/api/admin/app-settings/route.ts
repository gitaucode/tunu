import { NextResponse } from "next/server";
import { getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import {
  APP_SETTING_KEYS,
  getAppSettings,
  serializeAppSetting,
  type AppSettingKey,
} from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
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
    return NextResponse.json({ error: "Only TUNU admins can change app controls." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as {
    settings?: Record<string, unknown>;
    note?: string;
  };
  const incoming = body.settings && typeof body.settings === "object" ? body.settings : {};
  const updates: Array<{ key: AppSettingKey; value: string }> = [];

  try {
    for (const key of APP_SETTING_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(incoming, key)) continue;
      updates.push({ key, value: serializeAppSetting(key, incoming[key]) });
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid app setting." },
      { status: 400 },
    );
  }

  if (!updates.length) {
    return NextResponse.json({ error: "No app settings were supplied." }, { status: 400 });
  }

  const note = String(body.note || "").trim();
  if (note.length > 500) {
    return NextResponse.json({ error: "Change note must be under 500 characters." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  const statements = updates.map(({ key, value }) =>
    env.DB.prepare(`
      INSERT INTO app_settings (key, value, updated_at, updated_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).bind(key, value, now, access.identity.email),
  );

  statements.push(
    env.DB.prepare(`
      INSERT INTO moderation_actions
        (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
      VALUES (?, NULL, ?, NULL, NULL, 'app_settings_update', ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      access.identity.email,
      note || null,
      JSON.stringify({ changes: Object.fromEntries(updates.map(({ key, value }) => [key, value])) }),
      now,
    ),
  );

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true, settings: await getAppSettings(env.DB) });
}
