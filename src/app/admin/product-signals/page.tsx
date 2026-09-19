import { BarChart3 } from "lucide-react";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

const signalItems = [
  ["Onboarding","onboarding_completed"],["First swipe","first_swipe"],["Matches","match_created"],
  ["First message","first_message_sent"],["App installs","pwa_installed"],["Replay used","replay_used"],["Referrals","referral_completed"],
] as const;

export default async function AdminProductSignalsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;
  const since = Math.floor(Date.now()/1000) - 30*24*60*60;
  const analytics = await env.DB.prepare(`
    SELECT event_name, COUNT(*) AS count FROM analytics_events
    WHERE created_at >= ? GROUP BY event_name ORDER BY event_name
  `).bind(since).all<{event_name:string;count:number}>();
  const analyticsMap = new Map(analytics.results.map(row => [row.event_name, Number(row.count)]));

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.sectionLabel}>LAST 30 DAYS</span><h2>Product signals</h2></div>
          <span className={styles.panelHint}>Server-side milestone counts. No message bodies or photo content.</span>
        </div>
        <div className={styles.signalGrid}>
          {signalItems.map(([signalLabel,eventName]) => <article key={eventName}><span>{signalLabel}</span><strong>{analyticsMap.get(eventName) || 0}</strong></article>)}
        </div>
        {!analytics.results.length ? <div className={styles.emptyState}><BarChart3 size={24}/><strong>No product signals yet</strong><span>Milestone events will appear here as members use TUNU.</span></div> : null}
      </section>
    </div>
  );
}