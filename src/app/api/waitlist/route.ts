import { NextResponse } from "next/server";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/;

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
  await env.DB.prepare(`
    INSERT INTO launch_waitlist (email, platform, consented_at, joined_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET platform = excluded.platform, consented_at = excluded.consented_at
  `).bind(email, body.platform, now, now).run();

  // Same answer for new and repeat sign-ups, so no one can test whether an email is on the list.
  return NextResponse.json({ ok: true });
}
