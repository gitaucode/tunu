import { NextResponse } from "next/server";
import { getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  if (!isAdminHostRequest(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, request.headers, env);
  if (!access.ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.TUNU_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    return NextResponse.json({ error: "Resend email delivery is not configured." }, { status: 503 });
  }

  const adminUrl = (env.ADMIN_URL?.trim() || "https://admin.jointunu.com").replace(/\/+$/, "");
  try {
    await sendTunuEmail({
      apiKey,
      from,
      to: access.identity.email,
      subject: "TUNU Admin email delivery test",
      preheader: "Your TUNU Admin email configuration is working.",
      title: "Admin email delivery is working.",
      body: "This test confirms that TUNU can send email through the configured Resend account.",
      actionLabel: "Open TUNU Admin",
      actionUrl: adminUrl,
      categoryLabel: "TUNU SYSTEM TEST",
      footer: "This message was sent from the protected TUNU Admin dashboard.",
    });
  } catch (error) {
    console.error("TUNU admin email test failed", error);
    return NextResponse.json({ error: "The email provider rejected the test message." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
