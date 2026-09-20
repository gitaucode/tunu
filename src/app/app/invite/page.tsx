import Link from "next/link";
import { redirect } from "next/navigation";
import { Gift, UsersRound } from "lucide-react";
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
        <span className={styles.heroIcon}><Gift size={23} strokeWidth={1.8} aria-hidden="true" /></span>
        <span className={styles.eyebrow}>INVITE & EARN</span>
        <h1>Give {appSettings.referralRewardDays} days. Get {appSettings.referralRewardDays} days.</h1>
        <p>Invite a friend to TUNU. When she joins and completes her profile, you both get TUNU+ free.</p>
      </header>

      <section className={styles.shareCard}>
        <div className={styles.shareLead}>
          <div>
            <span className={styles.cardEyebrow}>YOUR INVITE</span>
            <h2>Share TUNU with someone you think belongs here.</h2>
          </div>
          <UsersRound size={23} strokeWidth={1.8} aria-hidden="true" />
        </div>

        <InviteActions code={referralCode} inviteUrl={inviteUrl} rewardDays={appSettings.referralRewardDays} />
      </section>

      <section className={styles.stats} aria-label="Referral progress">
        <div><strong>{qualified}</strong><span>Successful</span></div>
        <div><strong>{pending}</strong><span>Pending</span></div>
        <div><strong>{rewardDays}</strong><span>TUNU+ days earned</span></div>
      </section>

      <section className={styles.howItWorks}>
        <span className={styles.cardEyebrow}>HOW IT WORKS</span>
        <div className={styles.steps}>
          <div><strong>1</strong><p>Share your invite.</p></div>
          <div><strong>2</strong><p>She joins and completes her profile.</p></div>
          <div><strong>3</strong><p>You both get TUNU+.</p></div>
        </div>
      </section>

      <Link href="/app/plus" className={styles.plusLink}>See what TUNU+ includes</Link>
    </main>
  );
}
