import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppSettings } from "@/lib/app-settings";
import { getBrandSettings } from "@/lib/brand-settings";
import { getProductSettings } from "@/lib/product-settings";
import BrandWordmark from "@/components/brand-wordmark";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import AnnouncementBanner from "./announcement-banner";
import AppRefresh from "./app-refresh";
import AppNav from "./app-nav";
import MobileNav from "./mobile-nav";
import PlusIntroNudge from "./plus-intro-nudge";
import PullToRefresh from "./pull-to-refresh";
import styles from "./shell.module.css";
import maintenanceStyles from "./maintenance.module.css";

const RESTRICTED_STATUSES = new Set(["suspended", "banned", "deleted"]);

type ShellState = {
  email_verified: number | boolean | null;
  display_name: string | null;
  profile_completed_at: number | null;
  photo_id: string | null;
  status: string | null;
  likes_count: number;
  unread_messages: number;
  unread_notifications: number;
};

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const emailVerificationRequired = Boolean(
    env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim(),
  );

  const [shell, plusStatus, appSettings, brandSettings, productSettings] = await Promise.all([
    env.DB.prepare(`
      SELECT
        au."emailVerified" AS email_verified,
        p.display_name,
        p.profile_completed_at,
        (
          SELECT pp.id
          FROM profile_photos pp
          WHERE pp.user_id = au.id AND pp.is_primary = 1
          ORDER BY pp.position ASC
          LIMIT 1
        ) AS photo_id,
        u.status,
        (
          SELECT COUNT(*)
          FROM likes l
          WHERE l.recipient_id = au.id
            AND NOT EXISTS (
              SELECT 1 FROM likes mine
              WHERE mine.sender_id = au.id AND mine.recipient_id = l.sender_id
            )
            AND NOT EXISTS (
              SELECT 1 FROM passes ps
              WHERE ps.sender_id = au.id AND ps.recipient_id = l.sender_id
            )
            AND NOT EXISTS (
              SELECT 1 FROM blocks b
              WHERE (b.blocker_id = au.id AND b.blocked_id = l.sender_id)
                 OR (b.blocker_id = l.sender_id AND b.blocked_id = au.id)
            )
        ) AS likes_count,
        (
          SELECT COUNT(*)
          FROM messages msg
          JOIN conversations c ON c.id = msg.conversation_id
          JOIN matches m ON m.id = c.match_id
          WHERE msg.sender_id <> au.id
            AND msg.read_at IS NULL
            AND msg.deleted_at IS NULL
            AND m.unmatched_at IS NULL
            AND (m.user_a_id = au.id OR m.user_b_id = au.id)
        ) AS unread_messages,
        (
          SELECT COUNT(*)
          FROM notifications n
          WHERE n.user_id = au.id AND n.read_at IS NULL
        ) AS unread_notifications
      FROM "user" au
      LEFT JOIN profiles p ON p.user_id = au.id
      LEFT JOIN users u ON u.id = au.id
      WHERE au.id = ?
      LIMIT 1
    `).bind(session.user.id).first<ShellState>(),
    getTunuPlusStatus(env, session.user.id),
    getAppSettings(env.DB),
    getBrandSettings(env.DB),
    getProductSettings(env.DB),
  ]);

  if (!shell) redirect("/login");

  if (emailVerificationRequired) {
    const emailVerified = shell.email_verified === 1 || shell.email_verified === true;
    if (!emailVerified) {
      redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
    }
  }

  if (shell.status && RESTRICTED_STATUSES.has(shell.status)) redirect("/account-restricted");
  if (!shell.profile_completed_at) redirect("/onboarding?resume=1");

  if (appSettings.maintenanceMode) {
    return (
      <main className={maintenanceStyles.page}>
        <section className={maintenanceStyles.card}>
{brandSettings.markEnabled ? <img src="/api/brand/mark" alt="" width={48} height={48} /> : <BrandWordmark width={132} />}
          <span>TUNU MAINTENANCE</span>
          <h1>We’ll be right back.</h1>
          <p>{appSettings.maintenanceMessage}</p>
          <small>Your account and profile are safe. Try again shortly.</small>
        </section>
      </main>
    );
  }

  const incomingLikes = Number(shell.likes_count || 0);
  const unreadMessages = Number(shell.unread_messages || 0);
  const unreadNotifications = Number(shell.unread_notifications || 0);

  return (
    <div className={styles.shell}>
      <AppRefresh />
      <PullToRefresh />
      <a className={styles.skipLink} href="#app-content">Skip to content</a>
      <header className={styles.topbar}>
        <Link href="/app/swipe" className={styles.logo} aria-label="TUNU home">
{brandSettings.markEnabled ? <img src="/api/brand/mark" alt="" width={32} height={32} style={{ display: "block", width: 32, height: 32 }} /> : <BrandWordmark width={112} />}
        </Link>
        <AppNav
          displayName={shell.display_name || session.user.name || "TUNU member"}
          photoId={shell.photo_id}
          incomingLikes={incomingLikes}
          unreadMessages={unreadMessages}
          unreadNotifications={unreadNotifications}
          plusActive={plusStatus.active}
          plusEnabled={appSettings.plusEnabled}
          referralsEnabled={appSettings.referralsEnabled}
        />
      </header>
      {productSettings.announcementEnabled ? (
        <AnnouncementBanner
          title={productSettings.announcementTitle}
          message={productSettings.announcementMessage}
          dismissible={productSettings.announcementDismissible}
        />
      ) : null}
      <div className={styles.main} id="app-content">{children}</div>
      {appSettings.plusEnabled ? <PlusIntroNudge plusActive={plusStatus.active} /> : null}
      <MobileNav incomingLikes={incomingLikes} unreadMessages={unreadMessages} />
    </div>
  );
}
