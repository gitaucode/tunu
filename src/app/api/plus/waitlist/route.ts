import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { extendTunuPlus } from "@/lib/tunu-plus";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.plusEnabled) {
    return NextResponse.json({ error: "TUNU+ is temporarily unavailable." }, { status: 403 });
  }

  const email = String(session.user.email || "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Your account does not have an email address." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);

  await env.DB.prepare(`
    INSERT INTO tunu_plus_waitlist (user_id, email, joined_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET email = excluded.email
  `).bind(session.user.id, email, now).run();

  const claim = await env.DB.prepare(`
    UPDATE tunu_plus_waitlist
    SET reward_granted_at = ?
    WHERE user_id = ? AND reward_granted_at IS NULL
  `).bind(now, session.user.id).run();

  const newlyClaimed = Number(claim.meta.changes || 0) > 0;
  let plusUntil: number | null = null;

  if (newlyClaimed && appSettings.waitlistRewardDays > 0) {
    try {
      plusUntil = await extendTunuPlus(env, session.user.id, appSettings.waitlistRewardDays, "promo");
    } catch (error) {
      await env.DB.prepare(
        "UPDATE tunu_plus_waitlist SET reward_granted_at = NULL WHERE user_id = ? AND reward_granted_at = ?",
      ).bind(session.user.id, now).run().catch(() => undefined);
      throw error;
    }
  } else {
    const entitlement = await env.DB.prepare(
      "SELECT plus_until FROM tunu_plus_entitlements WHERE user_id = ? LIMIT 1",
    ).bind(session.user.id).first<{ plus_until: number }>();
    plusUntil = entitlement?.plus_until || null;
  }

  return NextResponse.json({
    ok: true,
    joined: true,
    newlyClaimed,
    rewardDays: appSettings.waitlistRewardDays,
    plusUntil,
    email,
  });
}
