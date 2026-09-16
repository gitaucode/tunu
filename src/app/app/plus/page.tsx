import { redirect } from "next/navigation";
import { Check, Gift, ShieldCheck, Sparkles } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { ensureReferralCode, formatTunuPlusPrice, getTunuPlusStatus, REFERRAL_REWARD_DAYS } from "@/lib/tunu-plus";
import InviteActions from "./invite-actions";
import styles from "./plus.module.css";

function formatDate(timestamp: number | null) {
  if (!timestamp) return null;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(timestamp * 1000));
}

export default async function TunuPlusPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, plusStatus, referralCode, referralStats] = await Promise.all([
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
  ]);

  const price = formatTunuPlusPrice(profile?.country_code);
  const qualified = Number(referralStats?.qualified || 0);
  const pending = Math.max(0, Number(referralStats?.total || 0) - qualified);
  const rewardDays = Number(referralStats?.reward_days || 0);
  const inviteUrl = `https://jointunu.com/signup/ref/${referralCode}`;

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.eyebrow}>TUNU+</span>
        <h1>More freedom to meet your person.</h1>
        <p>Keep the core TUNU experience free. TUNU+ adds more control, flexibility and room to explore.</p>
      </header>

      <section className={styles.plans} aria-label="TUNU plans">
        <article className={styles.plan}>
          <div className={styles.planTop}>
            <h2>Free</h2>
            <div className={styles.price}><strong>0</strong><span>forever</span></div>
          </div>
          <div className={styles.featureList}>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Create your profile</div>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Swipe and Discover</div>
            <div className={styles.feature}><Check size={17} strokeWidth={2} />Match and message</div>
            <div className={styles.feature}><ShieldCheck size={17} strokeWidth={2} />Safety, block and report tools</div>
          </div>
          <p className={styles.planNote}>TUNU will always keep the core dating experience usable without a subscription.</p>
        </article>

        <article className={`${styles.plan} ${styles.plus}`}>
          <div className={styles.planTop}>
            <h2>TUNU+</h2>
            <div className={styles.price}><strong>{price}</strong><span>per month</span></div>
          </div>
          <div className={styles.featureList}>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />Unlimited likes</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />See who likes you</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />Rewind accidental passes</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />Advanced filters</div>
            <div className={styles.feature}><Sparkles size={17} strokeWidth={2} />Incognito and Travel Mode</div>
          </div>
          <button className={styles.disabledButton} type="button" disabled>Payments open after beta</button>
          <p className={styles.planNote}>Beta pricing is fixed by your onboarding country and reviewed monthly.</p>
        </article>
      </section>

      <section className={styles.referral}>
        <div className={styles.referralHeader}>
          <div>
            <h2>Give a month. Get a month.</h2>
            <p>Invite a friend to TUNU. When she joins and completes her profile with the required photos, you both get {REFERRAL_REWARD_DAYS} days of TUNU+.</p>
          </div>
          <span className={styles.rewardBadge}>1 friend = 1 month</span>
        </div>

        <div className={styles.codeBox}>
          <span>YOUR INVITE CODE</span>
          <strong>{referralCode}</strong>
        </div>

        <InviteActions code={referralCode} inviteUrl={inviteUrl} />

        <div className={styles.stats}>
          <div className={styles.stat}><strong>{qualified}</strong><span>successful invites</span></div>
          <div className={styles.stat}><strong>{pending}</strong><span>pending invites</span></div>
          <div className={styles.stat}><strong>{rewardDays}</strong><span>Premium days earned</span></div>
        </div>
      </section>

      <section className={styles.status}>
        <div>
          <strong>{plusStatus.active ? "TUNU+ is active" : "You’re currently on TUNU Free"}</strong>
          <div><span>{plusStatus.active ? `Premium access until ${formatDate(plusStatus.plusUntil)}.` : "Refer a friend to unlock your first month free."}</span></div>
        </div>
        <Gift size={20} strokeWidth={1.8} aria-hidden="true" />
      </section>
    </main>
  );
}
