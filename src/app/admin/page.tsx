import {
  Activity,
  ArrowUpRight,
  Ban,
  BarChart3,
  CheckCircle2,
  CircleAlert,
  Flag,
  HeartHandshake,
  Mail,
  MessageSquareWarning,
  Radio,
  ShieldCheck,
  Users,
} from "lucide-react";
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

function formatShortDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
  }).format(new Date(timestamp * 1000));
}

function label(value: string) {
  return value.replaceAll("_", " ");
}

function badgeClass(status: string) {
  if (status === "banned" || status === "suspended") return `${styles.badge} ${styles.badgeDanger}`;
  if (status === "open" || status === "under_review") return `${styles.badge} ${styles.badgeWarning}`;
  if (status === "resolved" || status === "active") return `${styles.badge} ${styles.badgeSuccess}`;
  return `${styles.badge} ${styles.badgeNeutral}`;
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
          <a href="https://jointunu.com" className={styles.secondaryButton}>Return to TUNU</a>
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
    userCount,
    moderationCount,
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
    env.DB.prepare("SELECT COUNT(*) AS count FROM users WHERE status = 'active'").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM moderation_actions").first<{ count: number }>(),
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
      LIMIT 30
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
      LIMIT 30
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
      LIMIT 12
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
  const restrictedCount = (statusMap.get("suspended") || 0) + (statusMap.get("banned") || 0);
  const queueCount = (reportMap.get("open") || 0) + (reportMap.get("reviewing") || 0);

  const signalItems = [
    ["Onboarding", "onboarding_completed"],
    ["First swipe", "first_swipe"],
    ["Matches", "match_created"],
    ["First message", "first_message_sent"],
    ["App installs", "pwa_installed"],
    ["Replay used", "replay_used"],
    ["Referrals", "referral_completed"],
  ] as const;

  return (
    <main className={styles.adminShell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <img src="/pwa/tunu-mark.svg?v=2" alt="" width={34} height={34} />
          <div>
            <strong>TUNU</strong>
            <span>Admin</span>
          </div>
        </div>

        <nav className={styles.nav} aria-label="Admin navigation">
          <a href="#overview" className={styles.navActive}><Activity size={16} />Overview</a>
          <a href="#reports"><MessageSquareWarning size={16} />Reports <span>{queueCount}</span></a>
          <a href="#members"><Users size={16} />Members</a>
          <a href="#actions"><ShieldCheck size={16} />Action log</a>
          <a href="#signals"><BarChart3 size={16} />Product signals</a>
          <a href="#system"><Radio size={16} />System</a>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.adminIdentity}>
            <span className={styles.avatar}>{adminEmail.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{adminEmail}</strong>
              <span>{role}</span>
            </div>
          </div>
          <a href="https://jointunu.com" className={styles.sidebarLink}>
            Open TUNU <ArrowUpRight size={14} />
          </a>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div>
            <span className={styles.breadcrumb}>TUNU / Admin</span>
            <h1>Overview</h1>
          </div>
          <div className={styles.topbarMeta}>
            <span className={styles.rolePill}>{role}</span>
            <a href="https://jointunu.com" className={styles.secondaryButton}>Open TUNU <ArrowUpRight size={14} /></a>
          </div>
        </header>

        <div className={styles.content}>
          <section id="overview" className={styles.kpiGrid}>
            <article className={styles.kpiCard}>
              <div className={styles.kpiIcon}><Flag size={17} /></div>
              <span>Open reports</span>
              <strong>{reportMap.get("open") || 0}</strong>
              <small>{reportMap.get("reviewing") || 0} currently reviewing</small>
            </article>
            <article className={styles.kpiCard}>
              <div className={styles.kpiIcon}><Users size={17} /></div>
              <span>Active members</span>
              <strong>{Number(userCount?.count || 0)}</strong>
              <small>{flagged.results.length} visible in flagged queue</small>
            </article>
            <article className={styles.kpiCard}>
              <div className={styles.kpiIcon}><Ban size={17} /></div>
              <span>Restricted accounts</span>
              <strong>{restrictedCount}</strong>
              <small>{Number(blockCount?.count || 0)} total blocks</small>
            </article>
            <article className={styles.kpiCard}>
              <div className={styles.kpiIcon}><ShieldCheck size={17} /></div>
              <span>Moderation actions</span>
              <strong>{Number(moderationCount?.count || 0)}</strong>
              <small>Recorded in the audit log</small>
            </article>
          </section>

          <div className={styles.primaryGrid}>
            <section id="reports" className={`${styles.panel} ${styles.spanTwo}`}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.sectionLabel}>MODERATION QUEUE</span>
                  <h2>Recent reports</h2>
                </div>
                <span className={styles.countBadge}>{queueCount} need attention</span>
              </div>

              {reports.results.length ? (
                <div className={styles.tableWrap}>
                  <div className={styles.reportTable}>
                    <div className={`${styles.tableRow} ${styles.tableHead}`}>
                      <span>Member</span>
                      <span>Report</span>
                      <span>Status</span>
                      <span>Date</span>
                    </div>
                    {reports.results.map((report) => (
                      <div className={styles.reportRecord} key={report.id}>
                        <div className={styles.tableRow}>
                          <div className={styles.memberCell}>
                            <span className={styles.smallAvatar}>{(report.reported_name || report.reported_email || "?").slice(0, 1).toUpperCase()}</span>
                            <span>
                              <strong>{report.reported_name || "Unnamed member"}</strong>
                              <small>{report.reported_email}</small>
                            </span>
                          </div>
                          <div className={styles.reportReason}>
                            <strong>{label(report.category)}</strong>
                            <small>{report.details || "No extra details supplied."}</small>
                          </div>
                          <div><span className={badgeClass(report.status)}>{label(report.status)}</span></div>
                          <div className={styles.dateCell}>
                            <strong>{formatShortDate(report.created_at)}</strong>
                            <small>by {report.reporter_name || "member"}</small>
                          </div>
                        </div>
                        <div className={styles.inlineAction}>
                          <ReportAction reportId={report.id} currentStatus={report.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <CheckCircle2 size={24} />
                  <strong>Report queue is clear</strong>
                  <span>New member reports will appear here.</span>
                </div>
              )}
            </section>

            <section id="system" className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.sectionLabel}>OPERATIONS</span>
                  <h2>System health</h2>
                </div>
              </div>
              <div className={styles.healthList}>
                <div>
                  <span className={styles.healthIcon}><ShieldCheck size={16} /></span>
                  <span><strong>Admin authentication</strong><small>Cloudflare Access + admin role</small></span>
                  <span className={styles.healthOk}>Healthy</span>
                </div>
                <div>
                  <span className={styles.healthIcon}><Mail size={16} /></span>
                  <span><strong>Email delivery</strong><small>Resend transactional email</small></span>
                  <span className={emailConfigured ? styles.healthOk : styles.healthWarn}>{emailConfigured ? "Healthy" : "Needs setup"}</span>
                </div>
                <div>
                  <span className={styles.healthIcon}><Radio size={16} /></span>
                  <span><strong>Browser push</strong><small>VAPID configuration</small></span>
                  <span className={pushConfigured ? styles.healthOk : styles.healthWarn}>{pushConfigured ? "Healthy" : "Missing keys"}</span>
                </div>
                <div>
                  <span className={styles.healthIcon}><Activity size={16} /></span>
                  <span><strong>Database</strong><small>D1 operational data</small></span>
                  <span className={styles.healthOk}>Connected</span>
                </div>
              </div>
              <div className={styles.systemAction}>
                <EmailTestButton configured={emailConfigured} />
              </div>
            </section>
          </div>

          <div className={styles.secondaryGrid}>
            <section id="members" className={`${styles.panel} ${styles.membersPanel}`}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.sectionLabel}>MEMBER SAFETY</span>
                  <h2>Flagged accounts</h2>
                </div>
                <span className={styles.panelHint}>Reports, blocks and account restrictions</span>
              </div>

              {flagged.results.length ? (
                <div className={styles.flaggedList}>
                  {flagged.results.map((user) => (
                    <article className={styles.flaggedRow} key={user.id}>
                      <div className={styles.memberCell}>
                        <span className={styles.smallAvatar}>{(user.display_name || user.email).slice(0, 1).toUpperCase()}</span>
                        <span>
                          <strong>{user.display_name || "Unnamed member"}</strong>
                          <small>{user.email}</small>
                        </span>
                      </div>
                      <div className={styles.memberSignals}>
                        <span><strong>{Number(user.report_count)}</strong><small>reports</small></span>
                        <span><strong>{Number(user.blocked_by_count)}</strong><small>blocks</small></span>
                      </div>
                      <span className={badgeClass(user.status)}>{label(user.status)}</span>
                      <UserStatusAction userId={user.id} currentStatus={user.status} canManage={canManageAccountStatus(role)} />
                    </article>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <HeartHandshake size={24} />
                  <strong>No flagged members</strong>
                  <span>Reported, blocked or restricted accounts will appear here.</span>
                </div>
              )}
            </section>

            <section id="actions" className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.sectionLabel}>AUDIT TRAIL</span>
                  <h2>Recent actions</h2>
                </div>
              </div>

              {actions.results.length ? (
                <div className={styles.timeline}>
                  {actions.results.map((action, index) => (
                    <div className={styles.timelineItem} key={`${action.created_at}-${index}`}>
                      <span className={styles.timelineDot} />
                      <div>
                        <strong>{label(action.action)}</strong>
                        <p>{action.target_name || "Member"}{action.notes ? ` · ${action.notes}` : ""}</p>
                        <small>{action.actor_email || "TUNU admin"} · {formatDate(action.created_at)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  <ShieldCheck size={24} />
                  <strong>No moderation actions yet</strong>
                  <span>Admin activity will be recorded here.</span>
                </div>
              )}
            </section>
          </div>

          <section id="signals" className={`${styles.panel} ${styles.signalPanel}`}>
            <div className={styles.panelHeader}>
              <div>
                <span className={styles.sectionLabel}>LAST 30 DAYS</span>
                <h2>Product signals</h2>
              </div>
              <span className={styles.panelHint}>Server-side milestone counts. No message bodies or photo content.</span>
            </div>

            <div className={styles.signalGrid}>
              {signalItems.map(([signalLabel, eventName]) => (
                <article key={eventName}>
                  <span>{signalLabel}</span>
                  <strong>{analyticsMap.get(eventName) || 0}</strong>
                </article>
              ))}
            </div>
          </section>

          {!pushConfigured ? (
            <div className={styles.notice}>
              <CircleAlert size={17} />
              <div>
                <strong>Browser push is not configured.</strong>
                <span>Add the VAPID keys when you are ready to enable browser notifications.</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
