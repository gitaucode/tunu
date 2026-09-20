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
    if (accessDays === 7) return "Weekly subscription";
    if (accessDays === 365) return "Annual subscription";
    return "Monthly subscription";
  }
  if (kind === "subscription_renewal") return "Subscription renewal";
  if (kind === "prepaid") return `M-PESA ${accessDays || 30}-day access`;
  return kind.replaceAll("_", " ");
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

  const manageable = Boolean(
    subscription?.subscription_code
    && !["cancelled", "completed"].includes(subscription.status),
  );
  const canCancel = Boolean(
    subscription?.subscription_code
    && !["cancelled", "completed", "non_renewing"].includes(subscription.status),
  );

  const hasRecurringCard = Boolean(
    subscription?.subscription_code
    && !["cancelled", "completed"].includes(subscription.status),
  );

  const subscriptionStatusClass = subscription?.status === "active"
    ? styles.statusActive
    : subscription?.status === "attention"
      ? styles.statusAttention
      : styles.statusEnded;

  return (
    <main className={styles.page}>
      <Link href="/app/plus" className={styles.back}>
        <ArrowLeft size={14} /> Back to TUNU+
      </Link>

      <section className={styles.hero}>
        <div>
          <span className={styles.eyebrow}>BILLING & PAYMENTS</span>
          <h1>Your TUNU+ access.</h1>
          <p>See your paid access, recurring billing status and recent payments.</p>
        </div>
        <span className={styles.planPill}>{plusStatus.active ? "TUNU+ active" : "TUNU Free"}</span>
      </section>

      <Link href="/app/plus?checkout=1" className={styles.changePlan}>
        {hasRecurringCard ? "Add prepaid time" : plusStatus.active ? "Extend or subscribe" : "See TUNU+ plans"}
      </Link>

      <div className={styles.grid}>
        <section className={styles.panel}>
          <header>
            <div><span>ACCESS</span><h2>Current entitlement</h2></div>
            <ShieldCheck size={18} />
          </header>
          <div className={styles.facts}>
            <div><span>Current plan</span><strong>{plusStatus.active ? "TUNU+" : "Free"}</strong></div>
            <div><span>Access until</span><strong>{plusStatus.active ? date(plusStatus.plusUntil) : "No active expiry"}</strong></div>
            <div><span>Access source</span><strong>{plusStatus.source ? plusStatus.source.replaceAll("_", " ") : "None"}</strong></div>
          </div>
        </section>

        <section className={styles.panel}>
          <header>
            <div><span>RECURRING BILLING</span><h2>Card subscription</h2></div>
            <CreditCard size={18} />
          </header>
          {subscription ? (
            <>
              <div className={styles.facts}>
                <div><span>Status</span><strong className={subscriptionStatusClass}>{subscription.status.replaceAll("_", " ")}</strong></div>
                <div><span>Amount</span><strong>{subscription.amount && subscription.currency ? money(subscription.amount, subscription.currency) : "Not available"}</strong></div>
                <div><span>Next payment</span><strong>{date(subscription.next_payment_at)}</strong></div>
              </div>
              {manageable ? <ManageSubscription canCancel={canCancel} /> : null}
            </>
          ) : (
            <div className={styles.empty}>
              <CreditCard size={20} />
              <strong>No recurring card subscription</strong>
              <span>M-PESA prepaid access does not renew automatically.</span>
            </div>
          )}
        </section>
      </div>

      <section className={styles.panel}>
        <header>
          <div><span>PAYMENT HISTORY</span><h2>Recent payments</h2></div>
          <ReceiptText size={18} />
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
                  {transaction.status}
                </span>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <ReceiptText size={20} />
            <strong>No payments yet</strong>
            <span>Your payments will appear here after checkout.</span>
          </div>
        )}
      </section>

      <section className={styles.summary}>
        <ShieldCheck size={17} />
        <strong>Payment security</strong>
        <span>TUNU stores payment references, amounts and billing status. We do not store your card number, card PIN or M-PESA PIN.</span>
      </section>
    </main>
  );
}
