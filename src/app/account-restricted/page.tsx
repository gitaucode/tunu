import Link from "next/link";
import RestrictedSignOutButton from "./sign-out-button";
import styles from "../auth.module.css";

export default function AccountRestrictedPage() {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
        </header>
        <section className={styles.card}>
          <p className={styles.eyebrow}>ACCOUNT UNAVAILABLE</p>
          <h1>This account can’t use TUNU right now.</h1>
          <p className={styles.intro}>Access has been restricted for this account. If you believe this is a mistake, contact TUNU support from the public site.</p>
          <div className={styles.authActions}>
            <RestrictedSignOutButton />
            <Link href="/" className={styles.secondaryLink}>Back to TUNU</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
