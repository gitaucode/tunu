import { CheckCircle2 } from "lucide-react";
import { ReportAction } from "../moderation-actions";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

function label(value: string) { return value.replaceAll("_", " "); }
function badgeClass(status: string) {
  if (status === "open" || status === "under_review" || status === "reviewing") return `${styles.badge} ${styles.badgeWarning}`;
  if (status === "resolved") return `${styles.badge} ${styles.badgeSuccess}`;
  return `${styles.badge} ${styles.badgeNeutral}`;
}
function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }).format(new Date(timestamp * 1000));
}

export default async function AdminReportsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const reports = await env.DB.prepare(`
    SELECT r.id, r.category, r.details, r.status, r.created_at,
      reporter.display_name AS reporter_name,
      reported.display_name AS reported_name,
      ru.email AS reported_email
    FROM reports r
    LEFT JOIN profiles reporter ON reporter.user_id = r.reporter_id
    LEFT JOIN profiles reported ON reported.user_id = r.reported_user_id
    LEFT JOIN users ru ON ru.id = r.reported_user_id
    ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END, r.created_at DESC
    LIMIT 100
  `).all<{ id:string; category:string; details:string|null; status:string; created_at:number; reporter_name:string|null; reported_name:string|null; reported_email:string }>();

  const attentionCount = reports.results.filter((report) => report.status === "open" || report.status === "reviewing").length;

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.sectionLabel}>MODERATION</span><h2>Reports</h2></div>
          <span className={styles.countBadge}>{attentionCount} need attention</span>
        </div>

        {reports.results.length ? (
          <div className={styles.tableWrap}>
            <div className={styles.reportTable}>
              <div className={`${styles.tableRow} ${styles.tableHead}`}><span>Member</span><span>Report</span><span>Status</span><span>Date</span></div>
              {reports.results.map((report) => (
                <div className={styles.reportRecord} key={report.id}>
                  <div className={styles.tableRow}>
                    <div className={styles.memberCell}>
                      <span className={styles.smallAvatar}>{(report.reported_name || report.reported_email || "?").slice(0,1).toUpperCase()}</span>
                      <span><strong>{report.reported_name || "Unnamed member"}</strong><small>{report.reported_email}</small></span>
                    </div>
                    <div className={styles.reportReason}><strong>{label(report.category)}</strong><small>{report.details || "No extra details supplied."}</small></div>
                    <div><span className={badgeClass(report.status)}>{label(report.status)}</span></div>
                    <div className={styles.dateCell}><strong>{formatDate(report.created_at)}</strong><small>by {report.reporter_name || "member"}</small></div>
                  </div>
                  <div className={styles.inlineAction}><ReportAction reportId={report.id} currentStatus={report.status} /></div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className={styles.emptyState}><CheckCircle2 size={24}/><strong>Report queue is clear</strong><span>New member reports will appear here.</span></div>
        )}
      </section>
    </div>
  );
}