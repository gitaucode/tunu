import styles from "./loading.module.css";

export default function AppLoading() {
  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <div className={styles.card}>
        <span className={styles.spinner} aria-hidden="true" />
        <p>Loading…</p>
      </div>
    </div>
  );
}
