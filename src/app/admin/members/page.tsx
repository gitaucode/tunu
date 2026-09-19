import { Users } from "lucide-react";
import { canManageAccountStatus } from "@/lib/admin";
import { UserStatusAction } from "../moderation-actions";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

function label(value: string) { return value.replaceAll("_", " "); }
function badgeClass(status: string) {
  if (status === "banned" || status === "suspended") return `${styles.badge} ${styles.badgeDanger}`;
  if (status === "active") return `${styles.badge} ${styles.badgeSuccess}`;
  return `${styles.badge} ${styles.badgeNeutral}`;
}

export default async function AdminMembersPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const members = await env.DB.prepare(`
    SELECT u.id, u.email, u.status, u.created_at, p.display_name,
      COUNT(DISTINCT r.id) AS report_count,
      COUNT(DISTINCT b.blocker_id) AS blocked_by_count
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    LEFT JOIN reports r ON r.reported_user_id = u.id
    LEFT JOIN blocks b ON b.blocked_id = u.id
    WHERE u.status <> 'deleted'
    GROUP BY u.id, u.email, u.status, u.created_at, p.display_name
    ORDER BY CASE WHEN u.status <> 'active' THEN 0 ELSE 1 END, report_count DESC, blocked_by_count DESC, u.created_at DESC
    LIMIT 100
  `).all<{ id:string; email:string; status:string; created_at:number; display_name:string|null; report_count:number; blocked_by_count:number }>();

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.sectionLabel}>MEMBER MANAGEMENT</span><h2>Members</h2></div>
          <span className={styles.panelHint}>{members.results.length} members shown</span>
        </div>
        {members.results.length ? (
          <div className={styles.flaggedList}>
            {members.results.map((user) => (
              <article className={styles.flaggedRow} key={user.id}>
                <div className={styles.memberCell}>
                  <span className={styles.smallAvatar}>{(user.display_name || user.email).slice(0,1).toUpperCase()}</span>
                  <span><strong>{user.display_name || "Unnamed member"}</strong><small>{user.email}</small></span>
                </div>
                <div className={styles.memberSignals}>
                  <span><strong>{Number(user.report_count)}</strong><small>reports</small></span>
                  <span><strong>{Number(user.blocked_by_count)}</strong><small>blocks</small></span>
                </div>
                <span className={badgeClass(user.status)}>{label(user.status)}</span>
                <UserStatusAction userId={user.id} currentStatus={user.status} canManage={canManageAccountStatus(access.identity.role)} />
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}><Users size={24}/><strong>No members yet</strong><span>Member accounts will appear here.</span></div>
        )}
      </section>
    </div>
  );
}