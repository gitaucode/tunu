import Link from "next/link";
import { redirect } from "next/navigation";
import { Gift, Sparkles, UsersRound } from "lucide-react";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { ensureReferralCode } from "@/lib/tunu-plus";
import InviteActions from "./invite-actions";
import styles from "./invite.module.css";

export default async function InvitePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.referralsEnabled) redirect("/app/plus");

  const [referralCode, referralStats] = await Promise.all([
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

  const qualified = Number(referralStats?.qualified || 0);
  const pending = Math.max(0, Number(referralStats?.total || 0) - qualified);
  const rewardDays = Number(referralStats?.reward_days || 0);
  const inviteUrl = `https://jointunu.com/signup/ref/${referralCode}`;

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.heroIcon}><Gift size={24} strokeWidth={1.8} /></span>
        <span className={styles.eyebrow}>INVITE & EARN</span>
        <h1>Share TUNU. Earn TUNU+.</h1>
        <p>Invite a friend. When she joins and completes her profile, you both get {appSettings.referralRewardDays} days of TUNU+.</p>
      </header>

      <section className={styles.rewardCard}>
        <div className={styles.rewardTop}>
          <div>
            <span>YOUR REWARD</span>
            <strong>{appSettings.referralRewardDays} days of TUNU+</strong>
          </div>
          <Sparkles size={24} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <p>Each qualified friend earns the same reward too.</p>
      </section>

      <section className={styles.shareCard}>
        <div className={styles.cardHeading}>
          <div>
            <span>YOUR INVITE CODE</span>
            <h2>{referralCode}</h2>
          </div>
          <UsersRound size={24} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <InviteActions code={referralCode} inviteUrl={inviteUrl} rewardDays={appSettings.referralRewardDays} />
      </section>

      <section className={styles.stats} aria-label="Referral progress">
        <div><strong>{qualified}</strong><span>Successful invites</span></div>
        <div><strong>{pending}</strong><span>Pending invites</span></div>
        <div><strong>{rewardDays}</strong><span>TUNU+ days earned</span></div>
      </section>

      <section className={styles.howItWorks}>
        <span>HOW IT WORKS</span>
        <div><strong>1</strong><p>Share your invite link or code with a friend.</p></div>
        <div><strong>2</strong><p>She joins TUNU and completes the required profile steps.</p></div>
        <div><strong>3</strong><p>TUNU+ time is added to both accounts automatically.</p></div>
      </section>

      <Link href="/app/plus" className={styles.plusLink}>View TUNU+ benefits</Link>
    </main>
  );
}
