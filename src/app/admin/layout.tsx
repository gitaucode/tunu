import type { Metadata } from "next";
import { AdminShell } from "./admin-shell";
import { getAdminQueueCount, getAdminRequestContext } from "./admin-context";
import styles from "./admin.module.css";

export const metadata: Metadata = {
  title: "TUNU Admin",
  description: "Internal TUNU administration.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { env, access } = await getAdminRequestContext();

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

  const queueCount = await getAdminQueueCount(env.DB);

  return (
    <AdminShell
      adminEmail={access.identity.email}
      role={access.identity.role}
      queueCount={queueCount}
    >
      {children}
    </AdminShell>
  );
}
