import styles from "./loading.module.css";

export default function AppLoading() {
  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <div className={styles.card}>
        <div className={styles.mark} aria-hidden="true">✳</div>
        <p>Opening TUNU…</p>
      </div>
    </div>
  );
}
