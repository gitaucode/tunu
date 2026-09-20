import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { getAppSettings } from "@/lib/app-settings";
import { getProductSettings } from "@/lib/product-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import { FreePlanAction, PlusPlanAction } from "./plan-actions";
import styles from "./plus.module.css";

function formatDate(timestamp: number | null) {
  if (!timestamp) return null;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(timestamp * 1000));
}

type FeatureRow = {
  label: string;
  detail?: string;
};

function FeatureList({ features, compact = false }: { features: FeatureRow[]; compact?: boolean }) {
  return (
    <div className={compact ? styles.compactFeatureRows : styles.featureRows}>
      {features.map((feature) => (
        <div className={styles.featureIncluded} key={feature.label}>
          <span className={styles.featureStatus} aria-hidden="true">
            <Check size={compact ? 18 : 20} strokeWidth={2.2} />
          </span>
          <span className={styles.featureCopy}>
            <strong>{feature.label}</strong>
            {feature.detail ? <small>{feature.detail}</small> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

function MoreFeatures({ label, features }: { label: string; features: FeatureRow[] }) {
  return (
    <details className={styles.moreFeatures}>
      <summary>
        <span>{label}</span>
        <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
      </summary>
      <div className={styles.moreFeaturesBody}>
        <FeatureList features={features} compact />
      </div>
    </details>
  );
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

  const [appSettings, productSettings] = await Promise.all([
    getAppSettings(env.DB),
    getProductSettings(env.DB),
  ]);
  if (!appSettings.plusEnabled) redirect("/app/swipe");

  const [profile, plusStatus, subscription] = await Promise.all([
    env.DB.prepare("SELECT country_code FROM profiles WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ country_code: string | null }>(),
    getTunuPlusStatus(env, session.user.id),
    env.DB.prepare("SELECT status FROM billing_subscriptions WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ status: string }>(),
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
  const accountEmail = String(session.user.email || "");

  const freeEssentials: FeatureRow[] = [
    { label: "Meet, discover and match" },
    { label: "Message your matches" },
    { label: "Basic age and distance filters" },
    {
      label: productSettings.freeDailyLikes > 0
        ? `Up to ${productSettings.freeDailyLikes} likes per day`
        : "Likes during beta",
    },
  ];

  const freeMore: FeatureRow[] = [
    { label: "Create and manage your full profile" },
    {
      label: productSettings.freeDailyIntroductions > 0
        ? `Up to ${productSettings.freeDailyIntroductions} pre-match introductions per day`
        : "Pre-match introductions during beta",
    },
    { label: "See how many people like you" },
    { label: "Safety, block and report tools" },
  ];

  const plusEssentials: FeatureRow[] = [
    { label: "See who likes you" },
    { label: "Unlimited likes" },
    { label: "Advanced discovery filters" },
    { label: "Replay profiles you passed" },
    { label: "Incognito mode" },
  ];

  const plusMore: FeatureRow[] = [
    { label: "Unlimited pre-match introductions", detail: "Send TUNU-written introductions before matching." },
    { label: "Dating intention and shared-interest filters" },
    { label: "Verified and new-member filters" },
    { label: "Profile-completeness filter" },
    { label: "TUNU+ member badge", detail: "A distinct member badge, separate from identity verification." },
  ];

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.eyebrow}>TUNU PLANS</span>
        <h1>Choose what works for you.</h1>
        <p>Keep the essentials free, or unlock more control over who you meet and how you are discovered.</p>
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
        <article className={styles.freePlan}>
          <header className={styles.planHeader}>
            <div>
              <span className={styles.planKicker}>FREE</span>
              <h2>TUNU Free</h2>
              <p>Everything you need to meet, match and talk.</p>
            </div>
            <div className={styles.price}>
              <strong>KES 0</strong>
              <span>forever</span>
            </div>
          </header>

          <section className={styles.essentialFeatures}>
            <FeatureList features={freeEssentials} />
          </section>

          <MoreFeatures label="See all Free features" features={freeMore} />

          <div className={styles.planActionArea}>
            <FreePlanAction plusActive={plusStatus.active} />
          </div>
        </article>

        <article className={styles.plusPlan}>
          <header className={styles.plusPlanHeader}>
            <div>
              <span className={styles.plusWordmark}>TUNU<span>+</span></span>
              <p>More ways to find your person.</p>
            </div>
            <div className={styles.plusPrice}>
              <strong>{price}</strong>
              <span>{pricePeriod}</span>
            </div>
          </header>

          <div className={styles.plusFeatureBody}>
            <section className={styles.essentialFeatures}>
              <FeatureList features={plusEssentials} />
            </section>
            <MoreFeatures label="See all TUNU+ benefits" features={plusMore} />
          </div>

          <div className={styles.plusActionArea}>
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
                  ? "Weekly, monthly and annual options are available at checkout. Cancel recurring card plans anytime."
                  : appSettings.waitlistRewardDays > 0
                    ? `Join the beta waitlist to unlock ${appSettings.waitlistRewardDays} days free. No card required.`
                    : "Join the beta waitlist. No card required."}
            </p>
          </div>
        </article>
      </section>

      <section className={styles.status}>
        <div>
          <strong>{plusStatus.active ? "TUNU+ is active" : "You’re currently on TUNU Free"}</strong>
          <div><span>{
            plusStatus.active
              ? `Premium access until ${formatDate(plusStatus.plusUntil)}.`
              : countryCode === "KE" && billingReady
                ? "Upgrade whenever you want. Your matches and messages stay available on Free."
                : "TUNU+ billing is not yet available in your country."
          }</span></div>
        </div>
        <Link href="/app/plus/billing" className={styles.statusBilling}>Billing</Link>
      </section>
    </main>
  );
}
