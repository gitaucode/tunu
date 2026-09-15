import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import AppRefresh from "./app-refresh";
import AppNav from "./app-nav";
import MobileNav from "./mobile-nav";
import styles from "./shell.module.css";

const RESTRICTED_STATUSES = new Set(["suspended", "banned", "deleted"]);

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const emailVerificationRequired = Boolean(
    env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim(),
  );

  if (emailVerificationRequired) {
    const authUser = await env.DB.prepare(
      'SELECT "emailVerified" AS email_verified FROM "user" WHERE id = ? LIMIT 1',
    )
      .bind(session.user.id)
      .first<{ email_verified: number | boolean | null }>();

    const emailVerified = authUser?.email_verified === 1 || authUser?.email_verified === true;
    if (!emailVerified) {
      redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
    }
  }

  const [profile, likesCount, unreadCount, notificationCount] = await Promise.all([
    env.DB.prepare(`
      SELECT p.display_name, p.profile_completed_at, pp.id AS photo_id, u.status
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id = ?
      LIMIT 1
    `).bind(session.user.id).first<{ display_name: string; profile_completed_at: number | null; photo_id: string | null; status: string }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM likes l
      WHERE l.recipient_id = ?
        AND NOT EXISTS (SELECT 1 FROM likes mine WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id)
        AND NOT EXISTS (SELECT 1 FROM passes ps WHERE ps.sender_id = ? AND ps.recipient_id = l.sender_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
             OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
        )
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM messages msg
      JOIN conversations c ON c.id = msg.conversation_id
      JOIN matches m ON m.id = c.match_id
      WHERE msg.sender_id <> ?
        AND msg.read_at IS NULL
        AND msg.deleted_at IS NULL
        AND m.unmatched_at IS NULL
        AND (m.user_a_id = ? OR m.user_b_id = ?)
    `).bind(session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL")
      .bind(session.user.id)
      .first<{ count: number }>(),
  ]);

  if (profile?.status && RESTRICTED_STATUSES.has(profile.status)) redirect("/account-restricted");
  if (!profile?.profile_completed_at) redirect("/onboarding?resume=1");

  const incomingLikes = Number(likesCount?.count || 0);
  const unreadMessages = Number(unreadCount?.count || 0);
  const unreadNotifications = Number(notificationCount?.count || 0);

  return (
    <div className={styles.shell}>
      <AppRefresh />
      <a className={styles.skipLink} href="#app-content">Skip to content</a>
      <header className={styles.topbar}>
        <Link href="/app/swipe" className={styles.logo}>tunu<span>✳</span></Link>
        <AppNav
          displayName={profile.display_name || session.user.name || "TUNU member"}
          photoId={profile.photo_id}
          incomingLikes={incomingLikes}
          unreadMessages={unreadMessages}
          unreadNotifications={unreadNotifications}
        />
      </header>
      <div className={styles.main} id="app-content">{children}</div>
      <MobileNav incomingLikes={incomingLikes} unreadMessages={unreadMessages} />
    </div>
  );
}
