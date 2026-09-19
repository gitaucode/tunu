import { NextResponse } from "next/server";
import { getAdminRole, isAdminHostRequest } from "@/lib/admin";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  if (!isAdminHostRequest(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const role = await getAdminRole(env.DB, session.user.id);
  if (!role) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.TUNU_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    return NextResponse.json({ error: "Resend email delivery is not configured." }, { status: 503 });
  }

  const appUrl = (env.APP_URL?.trim() || "https://jointunu.com").replace(/\/+$/, "");
  try {
    await sendTunuEmail({
      apiKey,
      from,
      to: session.user.email,
      subject: "TUNU email delivery test",
      preheader: "Your TUNU email configuration is working.",
      title: "Email delivery is working.",
      body: "This test confirms that TUNU can send email through the configured Resend account.",
      actionLabel: "Open TUNU settings",
      actionUrl: `${appUrl}/app/settings`,
      categoryLabel: "TUNU SYSTEM TEST",
      footer: "This message was sent from the internal TUNU moderation dashboard.",
    });
  } catch (error) {
    console.error("TUNU email test failed", error);
    return NextResponse.json({ error: "The email provider rejected the test message." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
