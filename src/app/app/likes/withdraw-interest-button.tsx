"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Undo2, X } from "lucide-react";
import styles from "./likes.module.css";

export default function WithdrawInterestButton({ userId, displayName, afterWithdrawHref }: { userId: string; displayName: string; afterWithdrawHref?: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!confirming) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) setConfirming(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [confirming, loading]);

  async function withdraw() {
    if (loading) return;
    setLoading(true);
    setError("");
    const response = await fetch("/api/interests/withdraw", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: userId }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "Could not withdraw your interest.");
      return;
    }

    setConfirming(false);
    if (afterWithdrawHref) {
      router.push(afterWithdrawHref);
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.withdrawWrap}>
      <button type="button" className={styles.withdrawButton} onClick={() => { setError(""); setConfirming(true); }} disabled={loading}>
        <Undo2 size={15} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
        Withdraw interest
      </button>
      {error && !confirming ? <p className={styles.withdrawError}>{error}</p> : null}

      {confirming ? (
        <div className={styles.confirmBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) setConfirming(false); }}>
          <section className={styles.confirmDialog} role="alertdialog" aria-modal="true" aria-labelledby={`withdraw-title-${userId}`} aria-describedby={`withdraw-copy-${userId}`}>
            <button type="button" className={styles.confirmClose} onClick={() => setConfirming(false)} disabled={loading} aria-label="Close">
              <X size={18} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
            </button>
            <div className={styles.confirmMark}><Undo2 size={23} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" /></div>
            <span className={styles.confirmKicker}>YOUR INTEREST</span>
            <h2 id={`withdraw-title-${userId}`}>Withdraw your interest in {displayName}?</h2>
            <p id={`withdraw-copy-${userId}`}>She will no longer see your interest. Any introduction you sent with it will also be removed.</p>
            {error ? <p className={styles.confirmError}>{error}</p> : null}
            <div className={styles.confirmActions}>
              <button type="button" className={styles.confirmKeep} onClick={() => setConfirming(false)} disabled={loading}>Keep interest</button>
              <button type="button" className={styles.confirmWithdraw} onClick={withdraw} disabled={loading}>
                {loading ? "Withdrawing…" : "Withdraw"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
