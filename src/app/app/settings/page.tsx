import Link from "next/link";
import { redirect } from "next/navigation";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import PlusNudge from "../plus-nudge";
import ChangePassword from "./change-password";
import DataControls from "./data-controls";
import NotificationSettings from "./notification-settings";
import SignOutButton from "./sign-out-button";
import styles from "./settings.module.css";

function privacyLabel(value: string | null) {
  if (value === "after_match") return "Private until mutual interest";
  if (value === "approval_required") return "Private until approved";
  return "Public";
}

export default async function SettingsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, plusStatus] = await Promise.all([
    env.DB.prepare(`
      SELECT
        p.display_name,
        p.is_discoverable,
        p.show_distance,
        pp.visibility,
        COALESCE((SELECT us.allow_introductions FROM user_settings us WHERE us.user_id = p.user_id), 0) AS allow_introductions,
        COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) AS incognito_mode
      FROM profiles p
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id = ?
      LIMIT 1
    `).bind(session.user.id).first<{
      display_name: string;
      is_discoverable: number;
      show_distance: number;
      visibility: string | null;
      allow_introductions: number;
      incognito_mode: number;
    }>(),
    getTunuPlusStatus(env, session.user.id),
  ]);

  let notificationPreferences = { matches: true, messages: true, likes: true, introductions: true, emailActivity: false };
  try {
    const row = await env.DB.prepare(`
      SELECT push_matches, push_messages, push_likes, push_introductions, email_activity
      FROM user_settings WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      push_matches: number;
      push_messages: number;
      push_likes: number;
      push_introductions: number;
      email_activity: number;
    }>();
    if (row) {
      notificationPreferences = {
        matches: Boolean(row.push_matches),
        messages: Boolean(row.push_messages),
        likes: Boolean(row.push_likes),
        introductions: Boolean(row.push_introductions),
        emailActivity: Boolean(row.email_activity),
      };
    }
  } catch {
    const row = await env.DB.prepare("SELECT push_matches, push_messages FROM user_settings WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ push_matches: number; push_messages: number }>();
    if (row) {
      notificationPreferences = {
        ...notificationPreferences,
        matches: Boolean(row.push_matches),
        messages: Boolean(row.push_messages),
      };
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>SETTINGS</span>
        <h1>Keep TUNU yours.</h1>
        <p>Account details, privacy shortcuts and the controls that should stay out of your dating profile.</p>
      </header>

      <PlusNudge
        variant="strip"
        href={plusStatus.active ? "/app/plus/billing" : "/app/plus"}
        active={plusStatus.active}
        title={plusStatus.active ? "TUNU+ is active" : "You’re on TUNU Free"}
        description={plusStatus.active ? "Manage billing, receipts and renewal." : "See who likes you and extra discovery controls with TUNU+."}
        cta={plusStatus.active ? "Manage billing" : "See plans"}
      />

      <div className={styles.grid}>
        <section className={styles.card}>
          <div className={styles.cardHeading}><span>ACCOUNT</span><h2>Your account</h2></div>
          <div className={styles.rows}>
            <div><span><strong>Profile</strong><small>{profile?.display_name || session.user.name || "TUNU member"}</small></span><Link href="/app/profile">View profile</Link></div>
            <div><span><strong>Email</strong><small>{session.user.email}</small></span></div>
            <div>
              <span>
                <strong>Subscription</strong>
                <small>{plusStatus.active ? "TUNU+ is active" : "TUNU Free"}</small>
              </span>
              <Link href={plusStatus.active ? "/app/plus/billing" : "/app/plus"}>{plusStatus.active ? "Billing" : "Upgrade"}</Link>
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}><span>SECURITY</span><h2>Change password</h2></div>
          <p className={styles.copy}>Changing your password signs out your other active sessions. Use a password you do not use anywhere else.</p>
          <ChangePassword />
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}><span>NOTIFICATIONS</span><h2>Choose what brings you back</h2></div>
          <p className={styles.copy}>Everything still appears in TUNU. These controls decide what can also reach your browser or inbox.</p>
          <NotificationSettings initial={notificationPreferences} vapidPublicKey={env.VAPID_PUBLIC_KEY?.trim() || ""} />
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}><span>PRIVACY</span><h2>Current visibility</h2></div>
          <div className={styles.rows}>
            <div><span><strong>Appear in Discover</strong><small>{profile?.is_discoverable ? "Your profile can be discovered" : "Your profile is hidden"}</small></span><b>{profile?.is_discoverable ? "On" : "Off"}</b></div>
            <div><span><strong>Introductions</strong><small>{profile?.allow_introductions ? "One TUNU-written intro can arrive before a match" : "Only matches can start conversations"}</small></span><b>{profile?.allow_introductions ? "Open" : "Matches only"}</b></div>
            <div><span><strong>Incognito mode</strong><small>{plusStatus.active ? "Only women you like can discover you when enabled" : "Available with TUNU+"}</small></span><Link href="/app/profile#privacy">{plusStatus.active ? (profile?.incognito_mode ? "On" : "Off") : "TUNU+"}</Link></div>
            <div><span><strong>Show distance</strong><small>{profile?.show_distance ? "Approximate distance can be shown" : "Distance is hidden"}</small></span><b>{profile?.show_distance ? "On" : "Off"}</b></div>
            <div><span><strong>Photo visibility</strong><small>{privacyLabel(profile?.visibility || null)}</small></span><Link href="/app/profile#privacy">Change</Link></div>
          </div>
          <Link href="/app/profile#privacy" className={styles.secondaryAction}>Manage privacy & introductions</Link>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}><span>SAFETY</span><h2>Need help?</h2></div>
          <p className={styles.copy}>Review TUNU&apos;s safety guidance, community expectations and reporting information before meeting someone offline.</p>
          <Link href="/#safety" className={styles.secondaryAction}>Open safety guidance</Link>
        </section>


        <section className={`${styles.card} ${styles.accountCard}`}>
          <div className={styles.cardHeading}><span>SESSION</span><h2>Signed in on this device</h2></div>
          <p className={styles.copy}>Signing out does not hide or delete your TUNU profile.</p>
          <SignOutButton />
        </section>

        <section className={`${styles.card} ${styles.dataCard}`}>
          <div className={styles.cardHeading}><span>YOUR DATA</span><h2>Data & deletion</h2></div>
          <p className={styles.copy}>Download a copy of your TUNU data, remove all profile photos, or permanently delete your account.</p>
          <DataControls />
        </section>
      </div>
    </main>
  );
}
