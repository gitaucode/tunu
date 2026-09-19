import { getBrandSettings } from "@/lib/brand-settings";
import { getAdminRequestContext } from "../admin-context";
import BrandingForm from "./branding-form";
import styles from "../admin.module.css";

export default async function AdminBrandingPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const settings = await getBrandSettings(env.DB);

  return (
    <div className={styles.content}>
      <BrandingForm initialSettings={settings} canEdit={access.identity.role === "admin"} />
    </div>
  );
}
