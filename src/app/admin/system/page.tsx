import { Activity, CircleAlert, Mail, Radio, ShieldCheck } from "lucide-react";
import { EmailTestButton } from "../moderation-actions";
import { getAdminRequestContext } from "../admin-context";
import styles from "../admin.module.css";

export default async function AdminSystemPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;
  const emailConfigured = Boolean(env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim());
  const pushConfigured = Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim());

  return (
    <div className={styles.content}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}><div><span className={styles.sectionLabel}>OPERATIONS</span><h2>System health</h2></div></div>
        <div className={styles.healthList}>
          <div><span className={styles.healthIcon}><ShieldCheck size={16}/></span><span><strong>Admin authentication</strong><small>Cloudflare Access + admin role</small></span><span className={styles.healthOk}>Healthy</span></div>
          <div><span className={styles.healthIcon}><Mail size={16}/></span><span><strong>Email delivery</strong><small>Resend transactional email</small></span><span className={emailConfigured ? styles.healthOk : styles.healthWarn}>{emailConfigured ? "Healthy" : "Needs setup"}</span></div>
          <div><span className={styles.healthIcon}><Radio size={16}/></span><span><strong>Browser push</strong><small>VAPID configuration</small></span><span className={pushConfigured ? styles.healthOk : styles.healthWarn}>{pushConfigured ? "Healthy" : "Missing keys"}</span></div>
          <div><span className={styles.healthIcon}><Activity size={16}/></span><span><strong>Database</strong><small>D1 operational data</small></span><span className={styles.healthOk}>Connected</span></div>
        </div>
        <div className={styles.systemAction}><EmailTestButton configured={emailConfigured}/></div>
      </section>
      {!pushConfigured ? <div className={styles.notice}><CircleAlert size={17}/><div><strong>Browser push is not configured.</strong><span>Add the VAPID keys when you are ready to enable browser notifications.</span></div></div> : null}
    </div>
  );
}