import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getPaystackSubscriptionManageLink } from "@/lib/paystack";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const subscription = await env.DB.prepare(`
    SELECT subscription_code, status
    FROM billing_subscriptions
    WHERE user_id = ?
    LIMIT 1
  `).bind(session.user.id).first<{ subscription_code: string | null; status: string }>();

  if (!subscription?.subscription_code) {
    return NextResponse.json({ error: "No recurring subscription found." }, { status: 404 });
  }

  if (!["active", "non_renewing", "attention"].includes(subscription.status)) {
    return NextResponse.json({ error: "This subscription can no longer be managed." }, { status: 400 });
  }

  try {
    const response = await getPaystackSubscriptionManageLink(env, subscription.subscription_code);
    return NextResponse.json({ ok: true, url: response.data.link });
  } catch (error) {
    console.error("TUNU Paystack subscription manage link failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open subscription management." },
      { status: 502 },
    );
  }
}
