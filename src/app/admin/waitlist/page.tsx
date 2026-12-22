import { MailPlus } from "lucide-react";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

const LIST_LIMIT = 500;

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(timestamp * 1000));
}

export default async function AdminWaitlistPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const [totals, people] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS total, COALESCE(SUM(platform = 'android'), 0) AS android
      FROM launch_waitlist
    `).first<{ total: number; android: number }>(),
    env.DB.prepare(`
      SELECT email, platform, joined_at FROM launch_waitlist
      ORDER BY joined_at DESC LIMIT ?
    `).bind(LIST_LIMIT).all<{ email: string; platform: string; joined_at: number }>(),
  ]);

  const total = Number(totals?.total || 0);
  const android = Number(totals?.android || 0);

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.sectionLabel}>LAUNCH WAITLIST</span><h2>{total} waiting</h2></div>
          <span className={styles.panelHint}>
            {android} Android · {total - android} iPhone{total > LIST_LIMIT ? ` · newest ${LIST_LIMIT} shown` : ""}
          </span>
        </div>
        {people.results.length ? (
          <div className={styles.timeline}>
            {people.results.map((person) => (
              <div className={styles.timelineItem} key={person.email}>
                <span className={styles.timelineDot} />
                <div>
                  <strong style={{ textTransform: "none", overflowWrap: "anywhere" }}>{person.email}</strong>
                  <small>{person.platform === "ios" ? "iPhone" : "Android"} · {formatDate(person.joined_at)}</small>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}><MailPlus size={24} /><strong>No one on the list yet</strong><span>Sign-ups from jointunu.com appear here.</span></div>
        )}
      </section>
    </div>
  );
}
