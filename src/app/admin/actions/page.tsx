import { ShieldCheck } from "lucide-react";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

function label(value: string) { return value.replaceAll("_", " "); }
function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }).format(new Date(timestamp * 1000));
}

export default async function AdminActionsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const actions = await env.DB.prepare(`
    SELECT ma.action, ma.notes, ma.metadata_json, ma.created_at, ma.actor_email,
      target.display_name AS target_name
    FROM moderation_actions ma
    LEFT JOIN profiles target ON target.user_id = ma.target_user_id
    ORDER BY ma.created_at DESC
    LIMIT 100
  `).all<{ action:string; notes:string|null; metadata_json:string; created_at:number; actor_email:string|null; target_name:string|null }>();

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.sectionLabel}>AUDIT TRAIL</span><h2>Moderation actions</h2></div>
          <span className={styles.panelHint}>Newest actions first</span>
        </div>
        {actions.results.length ? (
          <div className={styles.timeline}>
            {actions.results.map((action,index) => (
              <div className={styles.timelineItem} key={`${action.created_at}-${index}`}>
                <span className={styles.timelineDot}/>
                <div><strong>{label(action.action)}</strong><p>{action.target_name || "Member"}{action.notes ? ` · ${action.notes}` : ""}</p><small>{action.actor_email || "TUNU admin"} · {formatDate(action.created_at)}</small></div>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}><ShieldCheck size={24}/><strong>No moderation actions yet</strong><span>Admin activity will be recorded here.</span></div>
        )}
      </section>
    </div>
  );
}