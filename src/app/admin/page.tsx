import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { canManageAccountStatus, getAdminAccess, isAdminHostname } from "@/lib/admin";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { EmailTestButton, ReportAction, UserStatusAction } from "./moderation-actions";
import styles from "./admin.module.css";

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp * 1000));
}

export default async function AdminDashboardPage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") || "";
  if (!isAdminHostname(host)) redirect("https://admin.jointunu.com");

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, requestHeaders, env);
  if (!access.ok) {
    const title = access.reason === "missing_config"
      ? "Admin verification needs configuration."
      : access.reason === "not_admin"
        ? "Admin access required."
        : "Cloudflare Access verification failed.";
    const copy = access.reason === "missing_config"
      ? "TUNU Admin needs the Cloudflare Access team domain and application audience configured before it can verify Access tokens."
      : access.reason === "not_admin"
        ? `${access.email} passed Cloudflare Access, but that email has not been granted a TUNU Admin role.`
        : "This request did not contain a valid Cloudflare Access application token.";

    return (
      <main className={styles.accessPage}>
        <section className={styles.accessCard}>
          <img src="/pwa/tunu-mark.svg?v=2" alt="" width={52} height={52} />
          <span className={styles.eyebrow}>TUNU INTERNAL</span>
          <h1>{title}</h1>
          <p>{copy}</p>
          <a href="https://jointunu.com" className={styles.back}>Return to TUNU</a>
        </section>
      </main>
    );
  }

  const { role, email: adminEmail } = access.identity;

  const since = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;

  const [
    reportCounts,
    blockCount,
    statusCounts,
    reports,
    flagged,
    actions,
    analytics,
  ] = await Promise.all([
    env.DB.prepare(`
      SELECT status, COUNT(*) AS count
      FROM reports
      GROUP BY status
    `).all<{ status: string; count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM blocks").first<{ count: number }>(),
    env.DB.prepare(`
      SELECT status, COUNT(*) AS count
      FROM users
      WHERE status <> 'deleted'
      GROUP BY status
    `).all<{ status: string; count: number }>(),
    env.DB.prepare(`
      SELECT
        r.id, r.category, r.details, r.status, r.created_at, r.reported_user_id,
        reporter.display_name AS reporter_name,
        reported.display_name AS reported_name,
        ru.email AS reported_email,
        ru.status AS reported_status
      FROM reports r
      LEFT JOIN profiles reporter ON reporter.user_id = r.reporter_id
      LEFT JOIN profiles reported ON reported.user_id = r.reported_user_id
      LEFT JOIN users ru ON ru.id = r.reported_user_id
      ORDER BY
        CASE r.status WHEN 'open' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END,
        r.created_at DESC
      LIMIT 50
    `).all<{
      id: string;
      category: string;
      details: string | null;
      status: string;
      created_at: number;
      reported_user_id: string;
      reporter_name: string | null;
      reported_name: string | null;
      reported_email: string;
      reported_status: string;
    }>(),
    env.DB.prepare(`
      SELECT
        u.id,
        u.email,
        u.status,
        p.display_name,
        COUNT(DISTINCT r.id) AS report_count,
        COUNT(DISTINCT b.blocker_id) AS blocked_by_count
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      LEFT JOIN reports r ON r.reported_user_id = u.id
      LEFT JOIN blocks b ON b.blocked_id = u.id
      WHERE EXISTS (SELECT 1 FROM reports rr WHERE rr.reported_user_id = u.id)
         OR EXISTS (SELECT 1 FROM blocks bb WHERE bb.blocked_id = u.id)
         OR u.status <> 'active'
      GROUP BY u.id, u.email, u.status, p.display_name
      ORDER BY report_count DESC, blocked_by_count DESC
      LIMIT 50
    `).all<{
      id: string;
      email: string;
      status: string;
      display_name: string | null;
      report_count: number;
      blocked_by_count: number;
    }>(),
    env.DB.prepare(`
      SELECT
        ma.action, ma.notes, ma.metadata_json, ma.created_at, ma.actor_email,
        target.display_name AS target_name
      FROM moderation_actions ma
      LEFT JOIN profiles target ON target.user_id = ma.target_user_id
      ORDER BY ma.created_at DESC
      LIMIT 40
    `).all<{
      action: string;
      notes: string | null;
      metadata_json: string;
      created_at: number;
      actor_email: string | null;
      target_name: string | null;
    }>(),
    env.DB.prepare(`
      SELECT event_name, COUNT(*) AS count
      FROM analytics_events
      WHERE created_at >= ?
      GROUP BY event_name
      ORDER BY event_name
    `).bind(since).all<{ event_name: string; count: number }>(),
  ]);

  const reportMap = new Map(reportCounts.results.map((row) => [row.status, Number(row.count)]));
  const statusMap = new Map(statusCounts.results.map((row) => [row.status, Number(row.count)]));
  const analyticsMap = new Map(analytics.results.map((row) => [row.event_name, Number(row.count)]));

  const emailConfigured = Boolean(env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim());
  const pushConfigured = Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim());

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>INTERNAL · {role.toUpperCase()}</span>
          <h1>Moderation & product health.</h1>
          <p>Reports, flagged accounts, delivery configuration and high-level product signals. Signed in through Cloudflare Access as {adminEmail}.</p>
        </div>
        <a href="https://jointunu.com" className={styles.back}>Open TUNU</a>
      </header>

      <section className={styles.metrics}>
        <article><span>Open reports</span><strong>{reportMap.get("open") || 0}</strong></article>
        <article><span>Reviewing</span><strong>{reportMap.get("reviewing") || 0}</strong></article>
        <article><span>Total blocks</span><strong>{Number(blockCount?.count || 0)}</strong></article>
        <article><span>Restricted accounts</span><strong>{(statusMap.get("suspended") || 0) + (statusMap.get("banned") || 0)}</strong></article>
      </section>

      <section className={styles.deliveryStrip}>
        <div><strong>Email delivery</strong><span className={emailConfigured ? styles.ok : styles.warn}>{emailConfigured ? "Configured" : "Missing Resend secrets"}</span><EmailTestButton configured={emailConfigured} /></div>
        <div><strong>Browser push</strong><span className={pushConfigured ? styles.ok : styles.warn}>{pushConfigured ? "Configured" : "Missing VAPID keys"}</span></div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>LAST 30 DAYS</span><h2>Product signals</h2></div>
          <p>Server-side milestone counts. These events intentionally avoid message bodies, photos and other sensitive content.</p>
        </div>
        <div className={styles.analyticsGrid}>
          <article><span>Onboarding completed</span><strong>{analyticsMap.get("onboarding_completed") || 0}</strong></article>
          <article><span>First swipe</span><strong>{analyticsMap.get("first_swipe") || 0}</strong></article>
          <article><span>Matches created</span><strong>{analyticsMap.get("match_created") || 0}</strong></article>
          <article><span>First message sent</span><strong>{analyticsMap.get("first_message_sent") || 0}</strong></article>
          <article><span>App installs</span><strong>{analyticsMap.get("pwa_installed") || 0}</strong></article>
          <article><span>Replay used</span><strong>{analyticsMap.get("replay_used") || 0}</strong></article>
          <article><span>Referral completed</span><strong>{analyticsMap.get("referral_completed") || 0}</strong></article>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>REPORT QUEUE</span><h2>Recent reports</h2></div>
          <p>Moderators can triage report status. Admins can also restrict an account from the flagged-members section.</p>
        </div>
        <div className={styles.reportList}>
          {reports.results.length ? reports.results.map((report) => (
            <article className={styles.reportCard} key={report.id}>
              <div className={styles.reportTop}>
                <div>
                  <span className={styles.status}>{report.status.replaceAll("_", " ")}</span>
                  <strong>{report.reported_name || "Unnamed member"}</strong>
                  <small>{report.reported_email} · {report.reported_status.replaceAll("_", " ")}</small>
                </div>
                <time>{formatDate(report.created_at)}</time>
              </div>
              <div className={styles.reportBody}>
                <div><b>{report.category.replaceAll("_", " ")}</b><p>{report.details || "No extra details supplied."}</p><small>Reported by {report.reporter_name || "a TUNU member"}</small></div>
                <ReportAction reportId={report.id} currentStatus={report.status} />
              </div>
            </article>
          )) : <p className={styles.empty}>No reports yet.</p>}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>FLAGGED MEMBERS</span><h2>Reported or blocked accounts</h2></div>
          <p>Counts are operational signals, not automatic guilt. Review reports and context before restricting an account.</p>
        </div>
        <div className={styles.memberList}>
          {flagged.results.length ? flagged.results.map((user) => (
            <article key={user.id}>
              <div>
                <strong>{user.display_name || "Unnamed member"}</strong>
                <span>{user.email}</span>
                <small>{Number(user.report_count)} reports · {Number(user.blocked_by_count)} people blocked this member</small>
              </div>
              <span className={styles.status}>{user.status.replaceAll("_", " ")}</span>
              <UserStatusAction userId={user.id} currentStatus={user.status} canManage={canManageAccountStatus(role)} />
            </article>
          )) : <p className={styles.empty}>No flagged accounts yet.</p>}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>AUDIT LOG</span><h2>Recent moderation actions</h2></div>
          <p>Every report-status and account-status change is recorded with the acting moderator.</p>
        </div>
        <div className={styles.auditList}>
          {actions.results.length ? actions.results.map((action, index) => (
            <div key={`${action.created_at}-${index}`}>
              <span><strong>{action.actor_email || "TUNU admin"}</strong> · {action.action.replaceAll("_", " ")}</span>
              <small>{action.target_name || "member"} · {formatDate(action.created_at)}{action.notes ? ` · ${action.notes}` : ""}</small>
            </div>
          )) : <p className={styles.empty}>No moderation actions yet.</p>}
        </div>
      </section>
    </main>
  );
}
