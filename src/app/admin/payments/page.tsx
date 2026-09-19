import { CreditCard, ReceiptText } from "lucide-react";
import { getAdminRequestContext } from "../admin-context";
import adminStyles from "../admin.module.css";
import styles from "./payments.module.css";

function date(timestamp: number | null) {
  if (!timestamp) return "Not available";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp * 1000));
}

function money(amount: number, currency = "KES") {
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

function kind(value: string, accessDays: number | null) {
  if (value === "subscription_initial") {
    if (accessDays === 7) return "Weekly subscription";
    if (accessDays === 365) return "Annual subscription";
    return "Monthly subscription";
  }
  if (value === "subscription_renewal") return "Subscription renewal";
  if (value === "prepaid") return `M-PESA ${accessDays || 30} days`;
  return value.replaceAll("_", " ");
}

export default async function AdminPaymentsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const since = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  const paystackReady = Boolean(env.PAYSTACK_SECRET_KEY?.trim());
  const weeklyReady = Boolean(env.PAYSTACK_PLAN_KES_WEEKLY?.trim());
  const monthlyReady = Boolean(env.PAYSTACK_PLAN_KES_MONTHLY?.trim());
  const annualReady = Boolean(env.PAYSTACK_PLAN_KES_ANNUAL?.trim());
  const recurringReady = paystackReady && weeklyReady && monthlyReady && annualReady;

  const [metrics, transactions, subscriptions] = await Promise.all([
    env.DB.prepare(`
      SELECT
        SUM(CASE WHEN status = 'success' AND paid_at >= ? THEN 1 ELSE 0 END) AS successful_30d,
        SUM(CASE WHEN status = 'success' AND paid_at >= ? AND currency = 'KES' THEN amount ELSE 0 END) AS gross_kes_30d,
        SUM(CASE WHEN status IN ('failed','abandoned') AND created_at >= ? THEN 1 ELSE 0 END) AS failed_30d,
        SUM(CASE WHEN status = 'success' AND kind = 'prepaid' AND paid_at >= ? THEN 1 ELSE 0 END) AS prepaid_30d,
        (SELECT COUNT(*) FROM billing_subscriptions WHERE status = 'active') AS active_subscriptions
      FROM billing_transactions
    `).bind(since, since, since, since).first<{
      successful_30d: number | null;
      gross_kes_30d: number | null;
      failed_30d: number | null;
      prepaid_30d: number | null;
      active_subscriptions: number | null;
    }>(),

    env.DB.prepare(`
      SELECT
        bt.reference,
        bt.kind,
        bt.channel,
        bt.currency,
        bt.amount,
        bt.status,
        bt.access_days,
        bt.paid_at,
        bt.created_at,
        u.email,
        p.display_name
      FROM billing_transactions bt
      JOIN users u ON u.id = bt.user_id
      LEFT JOIN profiles p ON p.user_id = bt.user_id
      ORDER BY bt.created_at DESC
      LIMIT 100
    `).all<{
      reference: string;
      kind: string;
      channel: string | null;
      currency: string;
      amount: number;
      status: string;
      access_days: number | null;
      paid_at: number | null;
      created_at: number;
      email: string;
      display_name: string | null;
    }>(),

    env.DB.prepare(`
      SELECT
        bs.status,
        bs.currency,
        bs.amount,
        bs.next_payment_at,
        bs.subscription_code,
        u.email,
        p.display_name
      FROM billing_subscriptions bs
      JOIN users u ON u.id = bs.user_id
      LEFT JOIN profiles p ON p.user_id = bs.user_id
      ORDER BY
        CASE bs.status WHEN 'attention' THEN 0 WHEN 'active' THEN 1 WHEN 'non_renewing' THEN 2 ELSE 3 END,
        bs.updated_at DESC
      LIMIT 50
    `).all<{
      status: string;
      currency: string | null;
      amount: number | null;
      next_payment_at: number | null;
      subscription_code: string | null;
      email: string;
      display_name: string | null;
    }>(),
  ]);

  return (
    <div className={adminStyles.content}>
      <div className={styles.stack}>
        <section className={styles.intro}>
          <div>
            <span>PAYMENTS</span>
            <h2>Track TUNU+ payments and recurring subscriptions.</h2>
            <p>Paystack transaction references, amounts and subscription state only. Card numbers and payment PINs are never stored by TUNU.</p>
          </div>
          <b className={styles.provider}>
            {!paystackReady ? "Paystack setup required" : recurringReady ? "Paystack ready" : "Paystack connected · card plans incomplete"}
          </b>
        </section>

        <section className={styles.kpis}>
          <article>
            <span>Successful payments</span>
            <strong>{Number(metrics?.successful_30d || 0)}</strong>
            <small>last 30 days</small>
          </article>
          <article>
            <span>KES gross</span>
            <strong>{money(Number(metrics?.gross_kes_30d || 0))}</strong>
            <small>successful payments · 30 days</small>
          </article>
          <article>
            <span>Active recurring</span>
            <strong>{Number(metrics?.active_subscriptions || 0)}</strong>
            <small>card subscriptions</small>
          </article>
          <article>
            <span>M-PESA passes</span>
            <strong>{Number(metrics?.prepaid_30d || 0)}</strong>
            <small>prepaid purchases · 30 days</small>
          </article>
          <article>
            <span>Failed / abandoned</span>
            <strong>{Number(metrics?.failed_30d || 0)}</strong>
            <small>checkout attempts · 30 days</small>
          </article>
        </section>

        <div className={styles.grid}>
          <section className={styles.panel}>
            <header>
              <div><span>TRANSACTIONS</span><h3>Recent payments</h3></div>
              <ReceiptText size={18} />
            </header>
            {transactions.results.length ? (
              <div className={styles.table}>
                <div className={styles.head}>
                  <span>Member</span>
                  <span>Type</span>
                  <span>Amount</span>
                  <span>Channel</span>
                  <span>Status</span>
                  <span>Date</span>
                </div>
                {transactions.results.map((transaction) => (
                  <article className={styles.row} key={transaction.reference}>
                    <div className={styles.member}>
                      <strong>{transaction.display_name || "Unnamed member"}</strong>
                      <small>{transaction.email}</small>
                    </div>
                    <span className={styles.kind}>{kind(transaction.kind, transaction.access_days)}</span>
                    <span className={styles.amount}>{money(Number(transaction.amount), transaction.currency)}</span>
                    <span className={styles.channel}>{transaction.channel ? transaction.channel.replaceAll("_", " ") : "Paystack"}</span>
                    <span className={`${styles.badge} ${transaction.status === "success" ? styles.success : ["failed", "abandoned", "refunded"].includes(transaction.status) ? styles.failed : ""}`}>{transaction.status}</span>
                    <span className={styles.date}>{date(transaction.paid_at || transaction.created_at)}</span>
                  </article>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>
                <ReceiptText size={21} />
                <strong>No payment attempts yet</strong>
                <span>Paystack transactions will appear here.</span>
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <header>
              <div><span>SUBSCRIPTIONS</span><h3>Recurring card billing</h3></div>
              <CreditCard size={18} />
            </header>
            {subscriptions.results.length ? (
              <div className={styles.subscriptionList}>
                {subscriptions.results.map((subscription, index) => (
                  <article className={styles.subscription} key={subscription.subscription_code || `${subscription.email}-${index}`}>
                    <div>
                      <strong>{subscription.display_name || subscription.email}</strong>
                      <small>
                        {subscription.amount && subscription.currency ? money(subscription.amount, subscription.currency) : "Amount unavailable"}
                        {" · "}
                        {subscription.next_payment_at ? `next ${date(subscription.next_payment_at)}` : "no next payment"}
                      </small>
                    </div>
                    <span className={subscription.status === "active" ? styles.subActive : subscription.status === "attention" ? styles.subAttention : undefined}>
                      {subscription.status.replaceAll("_", " ")}
                    </span>
                  </article>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>
                <CreditCard size={21} />
                <strong>No recurring subscriptions</strong>
                <span>Card subscriptions will appear after the first successful checkout.</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
