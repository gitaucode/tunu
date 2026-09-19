import { NextResponse } from "next/server";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = (rawCode || "").trim().toUpperCase();
  const signupUrl = new URL("/signup", request.url);

  if (!/^[A-Z2-9]{6}$/.test(code) || /[OI01]/.test(code)) {
    signupUrl.searchParams.set("invite", "invalid");
    return NextResponse.redirect(signupUrl);
  }

  const env = await getCloudflareEnv();
  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.referralsEnabled) {
    signupUrl.searchParams.set("invite", "disabled");
    const response = NextResponse.redirect(signupUrl);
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
    signupUrl.searchParams.set("invite", "invalid");
    return NextResponse.redirect(signupUrl);
  }

  signupUrl.searchParams.set("invite", code);
  const response = NextResponse.redirect(signupUrl);
  response.cookies.set("tunu_ref", code, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return response;
}
