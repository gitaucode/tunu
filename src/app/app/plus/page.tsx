import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ShieldCheck, Sparkles } from "lucide-react";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { ensureReferralCode, getTunuPlusStatus } from "@/lib/tunu-plus";
import InviteActions from "./invite-actions";
import { FreePlanAction, PlusPlanAction } from "./plan-actions";
import styles from "./plus.module.css";

function formatDate(timestamp: number | null) {
  if (!timestamp) return null;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(timestamp * 1000));
}

export default async function TunuPlusPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string | string[]; checkout?: string | string[] }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const params = await searchParams;
  const paymentState = String(Array.isArray(params.payment) ? params.payment[0] || "" : params.payment || "");
  const autoOpenCheckout = ["1", "true", "open"].includes(
    String(Array.isArray(params.checkout) ? params.checkout[0] || "" : params.checkout || "").toLowerCase(),
  );
  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.plusEnabled) redirect("/app/swipe");

  const [profile, plusStatus, referralCode, referralStats, subscription] = await Promise.all([
    env.DB.prepare("SELECT country_code FROM profiles WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ country_code: string | null }>(),
    getTunuPlusStatus(env, session.user.id),
    ensureReferralCode(env, session.user.id),
    env.DB.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'qualified' THEN 1 ELSE 0 END) AS qualified,
        COALESCE(SUM(CASE WHEN status = 'qualified' THEN reward_days ELSE 0 END), 0) AS reward_days
      FROM referrals
      WHERE inviter_user_id = ?
    `).bind(session.user.id).first<{ total: number; qualified: number; reward_days: number }>(),
    env.DB.prepare(`
      SELECT status FROM billing_subscriptions WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{ status: string }>(),
  ]);

  const countryCode = String(profile?.country_code || "").toUpperCase();
  const kenyaBillingAvailable = countryCode === "KE" && Boolean(env.PAYSTACK_SECRET_KEY?.trim());
  const price = kenyaBillingAvailable ? "KES 1,500" : "Coming soon";
  const pricePeriod = kenyaBillingAvailable ? "per month" : "in your country";
  const hasRecurringCard = Boolean(
    subscription?.status && !["cancelled", "completed"].includes(subscription.status),
  );
  const billingReady = Boolean(env.PAYSTACK_SECRET_KEY?.trim());
  const weeklyReady = billingReady && Boolean(env.PAYSTACK_PLAN_KES_WEEKLY?.trim());
  const monthlyReady = billingReady && Boolean(env.PAYSTACK_PLAN_KES_MONTHLY?.trim());
  const annualReady = billingReady && Boolean(env.PAYSTACK_PLAN_KES_ANNUAL?.trim());
  const qualified = Number(referralStats?.qualified || 0);
  const pending = Math.max(0, Number(referralStats?.total || 0) - qualified);
  const rewardDays = Number(referralStats?.reward_days || 0);
  const inviteUrl = `https://jointunu.com/signup/ref/${referralCode}`;
  const accountEmail = String(session.user.email || "");

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.eyebrow}>TUNU+</span>
        <h1>More control. Same real dating.</h1>
        <p>TUNU Free keeps the core experience open. TUNU+ adds extra control around discovery without putting matching or messaging behind a paywall.</p>
      </header>

      {paymentState ? (
        <div className={paymentState === "success" ? styles.paymentSuccess : paymentState === "processing" ? styles.paymentPending : styles.paymentNotice}>
          <strong>{paymentState === "success" ? "Payment confirmed" : paymentState === "processing" ? "Payment is still processing" : paymentState === "failed" ? "Payment was not completed" : "We’re checking that payment"}</strong>
          <span>{paymentState === "success" ? "Your TUNU+ access has been updated." : paymentState === "processing" ? "If you completed the payment, we’re confirming it now. Your access will update shortly." : paymentState === "failed" ? "No TUNU+ access was added. You can try again below." : "If the payment succeeded, your access will update as soon as it is confirmed."}</span>
          {paymentState === "success" || paymentState === "processing" ? (
            <Link href="/app/plus/billing" className={styles.paymentBannerLink}>View billing</Link>
          ) : null}
        </div>
      ) : null}

      <section className={styles.plans} id="plans" aria-label="TUNU plans">
        <article className={styles.plan}>
          <div className={styles.planTop}>
            <h2>Free</h2>
            <div className={styles.price}><strong>0</strong><span>forever</span></div>
          </div>
          <div className={styles.featureList}>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Create your profile</div>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Swipe and Discover</div>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Like and match</div>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Message your matches</div>
            {appSettings.replayEnabled ? <div className={styles.feature}><Check size={17} strokeWidth={2} />Replay passed profiles during beta</div> : null}
            <div className={styles.feature}><ShieldCheck size={17} strokeWidth={2} />Safety, block and report tools</div>
          </div>
          <FreePlanAction plusActive={plusStatus.active} />
          <p className={styles.planNote}>The core dating experience stays useful without a subscription.</p>
        </article>

        <article className={`${styles.plan} ${styles.plus}`}>
          <div className={styles.planTop}>
            <h2>TUNU+</h2>
            <div className={styles.price}><strong>{price}</strong><span>{pricePeriod}</span></div>
          </div>
          <div className={styles.featureList}>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />See who likes you before matching</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />Advanced discovery filters as they launch</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />New TUNU+ controls as they launch</div>
          </div>
          <PlusPlanAction
            active={plusStatus.active}
            email={accountEmail}
            rewardDays={appSettings.waitlistRewardDays}
            countryCode={countryCode}
            billingReady={billingReady}
            weeklyReady={weeklyReady}
            monthlyReady={monthlyReady}
            annualReady={annualReady}
            hasRecurringCard={hasRecurringCard}
            autoOpen={autoOpenCheckout}
          />
          <p className={styles.planNote}>
            {plusStatus.active
              ? `Your TUNU+ access is active until ${formatDate(plusStatus.plusUntil)}.`
              : countryCode === "KE" && billingReady
                ? "KES 1,500 / month. Or try 7 days for KES 450. Annual saves versus monthly."
                : appSettings.waitlistRewardDays > 0
                  ? `Join the beta waitlist to unlock ${appSettings.waitlistRewardDays} days free. No card required.`
                  : "Join the beta waitlist. No card required."}
          </p>
        </article>
      </section>

      {appSettings.referralsEnabled ? <section className={styles.referral}>
        <div className={styles.referralHeader}>
          <div>
            <h2>Give TUNU+. Get TUNU+.</h2>
            <p>Invite a friend to TUNU. When she joins and completes her profile with the required photos, you both get {appSettings.referralRewardDays} days of TUNU+.</p>
          </div>
          <span className={styles.rewardBadge}>1 friend = {appSettings.referralRewardDays} days each</span>
        </div>

        <div className={styles.codeBox}>
          <span>YOUR INVITE CODE</span>
          <strong>{referralCode}</strong>
        </div>

        <InviteActions code={referralCode} inviteUrl={inviteUrl} />

        <div className={styles.stats}>
          <div className={styles.stat}><strong>{qualified}</strong><span>successful invites</span></div>
          <div className={styles.stat}><strong>{pending}</strong><span>pending invites</span></div>
          <div className={styles.stat}><strong>{rewardDays}</strong><span>TUNU+ days earned</span></div>
        </div>
      </section> : null}

      <section className={styles.status}>
        <div>
          <strong>{plusStatus.active ? "TUNU+ is active" : "You’re currently on TUNU Free"}</strong>
          <div><span>{
            plusStatus.active
              ? `Premium access until ${formatDate(plusStatus.plusUntil)}.`
              : countryCode === "KE" && billingReady
                ? "Card renews automatically. M-PESA is prepaid."
                : appSettings.waitlistRewardDays > 0
                  ? `Choose TUNU+ above to join the beta waitlist and unlock ${appSettings.waitlistRewardDays} days free.`
                  : "Choose TUNU+ above to join the beta waitlist."
          }</span></div>
        </div>
        <Link href="/app/plus/billing" className={styles.statusBilling}>Billing</Link>
      </section>
    </main>
  );
}
