import { getProductSettings } from "@/lib/product-settings";
import { getAdminRequestContext } from "../admin-context";
import ProductSettingsForm from "./product-settings-form";
import styles from "../admin.module.css";

export default async function AdminProductSettingsPage() {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const settings = await getProductSettings(env.DB);

  return (
    <div className={styles.content}>
      <ProductSettingsForm initialSettings={settings} canEdit={access.identity.role === "admin"} />
    </div>
  );
}
