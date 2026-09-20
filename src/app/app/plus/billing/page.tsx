import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CreditCard, ReceiptText, ShieldCheck } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import ManageSubscription from "./manage-subscription";
import styles from "./billing.module.css";

function date(timestamp: number | null) {
  if (!timestamp) return "Not available";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp * 1000));
}

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount / 100);
  } catch {
    return `${currency} ${Math.round(amount / 100).toLocaleString("en")}`;
  }
}

function channelLabel(channel: string | null) {
  if (!channel) return "Payment";
  if (channel === "mobile_money") return "M-PESA";
  if (channel === "card") return "Card";
  return channel.replaceAll("_", " ");
}

function kindLabel(kind: string, accessDays: number | null) {
  if (kind === "subscription_initial") {
    if (accessDays === 7) return "Weekly TUNU+";
    if (accessDays === 365) return "Annual TUNU+";
    return "Monthly TUNU+";
  }
  if (kind === "subscription_renewal") return "TUNU+ renewal";
  if (kind === "prepaid") return `M-PESA · ${accessDays || 30} days`;
  return kind.replaceAll("_", " ");
}

function sourceLabel(source: string | null) {
  if (source === "paid") return "Paid access";
  if (source === "referral") return "Invite reward";
  if (source === "promo") return "Promotion";
  if (source === "admin") return "Complimentary access";
  return "TUNU+";
}

function paymentStatusLabel(status: string) {
  if (status === "success") return "Paid";
  if (status === "failed") return "Failed";
  if (status === "abandoned") return "Not completed";
  if (status === "refunded") return "Refunded";
  if (status === "pending") return "Pending";
  return status.replaceAll("_", " ");
}

function subscriptionStatusLabel(status: string) {
  if (status === "active") return "Renews automatically";
  if (status === "attention") return "Payment needs attention";
  if (status === "non_renewing" || status === "cancelled") return "Renewal is off";
  if (status === "completed") return "Ended";
  return "Starting";
}

export default async function BillingPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [plusStatus, subscription, transactions] = await Promise.all([
    getTunuPlusStatus(env, session.user.id),
    env.DB.prepare(`
      SELECT subscription_code, plan_code, currency, amount, status, next_payment_at, current_period_end
      FROM billing_subscriptions
      WHERE user_id = ?
      LIMIT 1
    `).bind(session.user.id).first<{
      subscription_code: string | null;
      plan_code: string | null;
      currency: string | null;
      amount: number | null;
      status: string;
      next_payment_at: number | null;
      current_period_end: number | null;
    }>(),
    env.DB.prepare(`
      SELECT reference, kind, channel, currency, amount, status, access_days, paid_at, created_at
      FROM billing_transactions
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 30
    `).bind(session.user.id).all<{
      reference: string;
      kind: string;
      channel: string | null;
      currency: string;
      amount: number;
      status: string;
      access_days: number | null;
      paid_at: number | null;
      created_at: number;
    }>(),
  ]);

  const subscriptionStatus = subscription?.status || null;
  const manageable = Boolean(
    subscription?.subscription_code
    && !["cancelled", "completed"].includes(subscription.status),
  );
  const canCancel = Boolean(
    subscription?.subscription_code
    && !["cancelled", "completed", "non_renewing"].includes(subscription.status),
  );
  const hasActiveRecurring = Boolean(subscription?.subscription_code && subscriptionStatus === "active");
  const renewalOff = Boolean(subscription && ["non_renewing", "cancelled"].includes(subscription.status));
  const needsAttention = subscriptionStatus === "attention";
  const hadPlus = Boolean(plusStatus.plusUntil);
  const expiry = date(plusStatus.plusUntil);

  let headline = "You’re on TUNU Free.";
  let description = "Upgrade anytime to unlock the full TUNU+ experience.";
  let primaryCta = "Choose a TUNU+ plan";
  let primaryHref = "/app/plus?checkout=1";

  if (plusStatus.active && needsAttention) {
    headline = "Your TUNU+ is still active.";
    description = `We couldn’t renew your card. Update your payment method before ${expiry} to keep TUNU+.`;
    primaryCta = "Fix payment";
    primaryHref = "#subscription";
  } else if (plusStatus.active && renewalOff) {
    headline = `Your TUNU+ stays active until ${expiry}.`;
    description = "Automatic renewal is off. You won’t be charged again.";
    primaryCta = "Choose another plan";
  } else if (plusStatus.active && hasActiveRecurring) {
    headline = "Your TUNU+ is active.";
    description = subscription?.next_payment_at && subscription.amount && subscription.currency
      ? `Renews on ${date(subscription.next_payment_at)} for ${money(subscription.amount, subscription.currency)}.`
      : "Your card subscription renews automatically.";
    primaryCta = "Add prepaid time";
  } else if (plusStatus.active) {
    headline = "Your TUNU+ is active.";
    description = `Active until ${expiry}. This access does not renew automatically.`;
    primaryCta = "Extend TUNU+";
  } else if (hadPlus) {
    headline = "Your TUNU+ has ended.";
    description = "Upgrade again anytime to restore your TUNU+ benefits.";
  }

  const subscriptionStatusClass = subscriptionStatus === "active"
    ? styles.statusActive
    : subscriptionStatus === "attention"
      ? styles.statusAttention
      : styles.statusEnded;

  const accessUntil = plusStatus.active ? expiry : null;

  return (
    <main className={styles.page}>
      <Link href="/app/plus" className={styles.back}>
        <ArrowLeft size={14} /> Back to TUNU+
      </Link>

      <section className={`${styles.hero} ${needsAttention ? styles.heroAttention : ""}`}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>YOUR MEMBERSHIP</span>
          <h1>{headline}</h1>
          <p>{description}</p>

          <div className={styles.membershipMeta}>
            <span>{plusStatus.active ? "TUNU+" : "TUNU Free"}</span>
            {plusStatus.active && plusStatus.plusUntil ? <span>Until {expiry}</span> : null}
            {plusStatus.active ? <span>{sourceLabel(plusStatus.source)}</span> : null}
          </div>

          <Link href={primaryHref} className={styles.primaryAction}>{primaryCta}</Link>
        </div>

        <span className={styles.planPill}>{needsAttention ? "Action needed" : plusStatus.active ? "Active" : "Free"}</span>
      </section>

      {subscription ? (
        <section className={styles.panel} id="subscription">
          <header>
            <div><span>CARD SUBSCRIPTION</span><h2>Your renewal</h2></div>
            <CreditCard size={18} aria-hidden="true" />
          </header>

          <div className={styles.facts}>
            <div><span>Status</span><strong className={subscriptionStatusClass}>{subscriptionStatusLabel(subscription.status)}</strong></div>
            <div><span>Price</span><strong>{subscription.amount && subscription.currency ? money(subscription.amount, subscription.currency) : "Not available"}</strong></div>
            <div>
              <span>{subscription.status === "active" ? "Next charge" : "TUNU+ access"}</span>
              <strong>
                {subscription.status === "active"
                  ? date(subscription.next_payment_at)
                  : plusStatus.active
                    ? `Until ${expiry}`
                    : "Ended"}
              </strong>
            </div>
          </div>

          {needsAttention ? (
            <p className={styles.attentionNote}>Update your payment method to keep automatic renewal on.</p>
          ) : renewalOff && plusStatus.active ? (
            <p className={styles.renewalNote}>No more automatic charges. Your current TUNU+ stays active until {expiry}.</p>
          ) : null}

          {manageable ? (
            <ManageSubscription
              canCancel={canCancel}
              status={subscription.status}
              accessUntil={accessUntil}
            />
          ) : null}
        </section>
      ) : null}

      <section className={styles.panel}>
        <header>
          <div><span>PAYMENTS</span><h2>Recent activity</h2></div>
          <ReceiptText size={18} aria-hidden="true" />
        </header>

        {transactions.results.length ? (
          <div className={styles.transactions}>
            {transactions.results.map((transaction) => (
              <article className={styles.transaction} key={transaction.reference}>
                <div>
                  <strong>{kindLabel(transaction.kind, transaction.access_days)}</strong>
                  <small>{channelLabel(transaction.channel)} · {date(transaction.paid_at || transaction.created_at)}</small>
                </div>
                <span className={styles.amount}>{money(Number(transaction.amount), transaction.currency)}</span>
                <span className={`${styles.badge} ${transaction.status === "success" ? styles.badgeSuccess : ["failed", "abandoned", "refunded"].includes(transaction.status) ? styles.badgeFailed : ""}`}>
                  {paymentStatusLabel(transaction.status)}
                </span>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <ReceiptText size={20} />
            <strong>No payments yet</strong>
            <span>Your TUNU+ payments will appear here.</span>
          </div>
        )}
      </section>

      <section className={styles.summary}>
        <ShieldCheck size={17} aria-hidden="true" />
        <strong>Your payment details stay private.</strong>
        <span>TUNU does not store your card number, card PIN or M-PESA PIN.</span>
      </section>
    </main>
  );
}
