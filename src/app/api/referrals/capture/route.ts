import { NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const body = await request.json().catch(() => ({})) as { code?: string };
  const code = (body.code || "").trim().toUpperCase();
  if (!code) {
    const response = NextResponse.json({ ok: true, cleared: true });
    response.cookies.set("tunu_ref", "", { path: "/", maxAge: 0 });
    return response;
  }
  if (!/^[A-Z2-9]{6}$/.test(code) || /[OI01]/.test(code)) {
    return NextResponse.json({ error: "That invite code isn’t valid." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.referralsEnabled) {
    const response = NextResponse.json({ ok: true, disabled: true });
    response.cookies.set("tunu_ref", "", { path: "/", maxAge: 0 });
    return response;
  }

  const referral = await env.DB.prepare(`
    SELECT rc.user_id
    FROM referral_codes rc
    JOIN users u ON u.id = rc.user_id
    JOIN profiles p ON p.user_id = rc.user_id
    WHERE rc.code = ? COLLATE NOCASE
      AND u.status = 'active'
      AND p.profile_completed_at IS NOT NULL
    LIMIT 1
  `).bind(code).first<{ user_id: string }>();

  if (!referral) {
    return NextResponse.json({ error: "That invite code isn’t valid." }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, code });
  response.cookies.set("tunu_ref", code, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return response;
}
