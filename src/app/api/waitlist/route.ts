import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getCloudflareEnv, type CloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";
import { MARKETING_URL } from "@/lib/public-urls";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/;

/** Confirms a first sign-up by email. Runs after the response, so it can't delay or fail the sign-up. */
async function sendConfirmation(env: CloudflareEnv, email: string, platform: "android" | "ios") {
  if (!env.RESEND_API_KEY || !env.TUNU_EMAIL_FROM) {
    console.error("Waitlist confirmation skipped: email delivery is not configured.");
    return;
  }
  const task = sendTunuEmail({
    apiKey: env.RESEND_API_KEY,
    from: env.TUNU_EMAIL_FROM,
    to: email,
    subject: "You’re on the TUNU waitlist",
    preheader: "We’ll email you when TUNU is ready for your phone.",
    categoryLabel: "TUNU WAITLIST",
    title: "You’re on the list.",
    body: `Thanks for joining. We’ll email you when TUNU is ready for ${platform === "ios" ? "iPhone" : "Android"}. There’s nothing else you need to do.`,
    actionLabel: "Visit TUNU",
    actionUrl: MARKETING_URL,
    footer: "You’re getting this because this address was added to the waitlist at jointunu.com. If that wasn’t you, or you want to be removed, email support@jointunu.com.",
  }).catch((error) => console.error("Waitlist confirmation failed", error));
  const { ctx } = await getCloudflareContext({ async: true });
  ctx.waitUntil(task);
}

/** Launch waitlist sign-up from the marketing site. Public: no session needed. */
export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Hidden field that only bots fill in. Answer as if it worked.
  if (body.website) return NextResponse.json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) {
    return NextResponse.json({ error: "Check your email address and try again." }, { status: 400 });
  }
  if (body.platform !== "android" && body.platform !== "ios") {
    return NextResponse.json({ error: "Choose Android or iPhone." }, { status: 400 });
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: "Tick the box so we can email you." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  const env = await getCloudflareEnv();
  const added = await env.DB.prepare(`
    INSERT INTO launch_waitlist (email, platform, consented_at, joined_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `).bind(email, body.platform, now, now).run();

  if (added.meta.changes > 0) {
    // Only the first sign-up is emailed, so the form can't be used to flood someone's inbox.
    await sendConfirmation(env, email, body.platform).catch((error) => {
      console.error("Waitlist confirmation failed", error);
    });
  } else {
    await env.DB.prepare("UPDATE launch_waitlist SET platform = ?, consented_at = ? WHERE email = ?")
      .bind(body.platform, now, email).run();
  }

  // Same answer for new and repeat sign-ups, so no one can test whether an email is on the list.
  return NextResponse.json({ ok: true });
}
