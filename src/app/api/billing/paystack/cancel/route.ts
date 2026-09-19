import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { disablePaystackSubscription, fetchPaystackSubscription } from "@/lib/paystack";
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
    SELECT subscription_code, email_token, status, current_period_end
    FROM billing_subscriptions
    WHERE user_id = ?
    LIMIT 1
  `).bind(session.user.id).first<{
    subscription_code: string | null;
    email_token: string | null;
    status: string;
    current_period_end: number | null;
  }>();

  if (!subscription?.subscription_code) {
    return NextResponse.json({ error: "No recurring subscription found." }, { status: 404 });
  }

  if (["cancelled", "completed", "non_renewing"].includes(subscription.status)) {
    return NextResponse.json({ error: "This subscription is already set not to renew." }, { status: 400 });
  }

  let emailToken = subscription.email_token;

  if (!emailToken) {
    try {
      const remote = await fetchPaystackSubscription(env, subscription.subscription_code);
      emailToken = remote.data.email_token || null;

      if (emailToken) {
        await env.DB.prepare(
          "UPDATE billing_subscriptions SET email_token = ?, status = ?, updated_at = ? WHERE user_id = ?",
        ).bind(
          emailToken,
          remote.data.status === "active" ? "active" : subscription.status,
          Math.floor(Date.now() / 1000),
          session.user.id,
        ).run();
      }
    } catch (error) {
      console.error("TUNU could not refresh Paystack subscription before cancellation", error);
    }
  }

  if (!emailToken) {
    return NextResponse.json(
      { error: "Paystack has not supplied the cancellation token yet. Try again shortly or use Manage payment method." },
      { status: 409 },
    );
  }

  try {
    await disablePaystackSubscription(env, subscription.subscription_code, emailToken);

    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(`
      UPDATE billing_subscriptions
      SET status = 'cancelled',
          next_payment_at = NULL,
          updated_at = ?
      WHERE user_id = ?
    `).bind(now, session.user.id).run();

    return NextResponse.json({
      ok: true,
      accessUntil: subscription.current_period_end,
    });
  } catch (error) {
    console.error("TUNU Paystack subscription cancellation failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not cancel subscription." },
      { status: 502 },
    );
  }
}
