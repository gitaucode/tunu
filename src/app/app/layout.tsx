import Link from "next/link";
import { redirect } from "next/navigation";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import AppRefresh from "./app-refresh";
import AppNav from "./app-nav";
import MobileNav from "./mobile-nav";
import PlusIntroNudge from "./plus-intro-nudge";
import PullToRefresh from "./pull-to-refresh";
import styles from "./shell.module.css";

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

  const [shell, plusStatus] = await Promise.all([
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
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 418 416"
            width="32"
            height="32"
            style={{ display: "block", width: 32, height: 32 }}
          >
            <path
              fill="#F18AA4"
              fillRule="evenodd"
              d="M 49 35 L 34 50 L 16 76 L 5 103 L 0 129 L 0 362 L 4 377 L 13 393 L 30 408 L 50 415 L 286 415 L 310 411 L 333 403 L 355 391 L 377 373 L 390 358 L 407 328 L 415 302 L 417 286 L 417 263 L 413 239 L 400 206 L 383 181 L 365 163 L 341 147 L 312 135 L 288 131 L 277 91 L 260 60 L 235 33 L 201 12 L 179 4 L 157 0 L 122 1 L 85 12 L 65 23 Z M 78 71 L 96 58 L 125 47 L 151 45 L 178 51 L 200 63 L 220 82 L 233 103 L 240 126 L 239 130 L 197 136 L 161 149 L 135 165 L 112 187 L 95 216 L 90 238 L 93 266 L 100 283 L 109 296 L 132 316 L 144 322 L 159 326 L 187 326 L 202 322 L 219 314 L 238 300 L 260 274 L 275 244 L 282 221 L 284 206 L 265 201 L 238 201 L 232 226 L 220 250 L 203 269 L 181 281 L 162 280 L 154 276 L 144 267 L 136 250 L 136 238 L 142 223 L 153 209 L 166 198 L 179 190 L 199 182 L 227 176 L 248 174 L 274 174 L 293 177 L 323 189 L 338 200 L 356 221 L 367 244 L 371 262 L 371 285 L 368 299 L 357 324 L 338 346 L 309 364 L 283 371 L 55 371 L 49 367 L 46 361 L 46 136 L 48 122 L 54 104 L 63 88 Z"
            />
          </svg>
        </Link>
        <AppNav
          displayName={shell.display_name || session.user.name || "TUNU member"}
          photoId={shell.photo_id}
          incomingLikes={incomingLikes}
          unreadMessages={unreadMessages}
          unreadNotifications={unreadNotifications}
          plusActive={plusStatus.active}
        />
      </header>
      <div className={styles.main} id="app-content">{children}</div>
      <PlusIntroNudge plusActive={plusStatus.active} />
      <MobileNav incomingLikes={incomingLikes} unreadMessages={unreadMessages} />
    </div>
  );
}
