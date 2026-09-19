import { getAppSettings } from "@/lib/app-settings";
import { getAdminRequestContext } from "../admin-context";
import AppControlsForm from "./app-controls-form";
import styles from "../admin.module.css";

export default async function AdminAppControlsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const settings = await getAppSettings(env.DB);

  return (
    <div className={styles.content}>
      <div className={styles.controlIntro}>
        <div>
          <span className={styles.sectionLabel}>CONTROL ROOM</span>
          <h2>Change how TUNU behaves without changing code.</h2>
          <p>Feature switches, maintenance controls and growth rewards are applied from the database on live requests.</p>
        </div>
        <span className={styles.livePill}>LIVE SETTINGS</span>
      </div>
      <AppControlsForm initialSettings={settings} canEdit={access.identity.role === "admin"} />
    </div>
  );
}
