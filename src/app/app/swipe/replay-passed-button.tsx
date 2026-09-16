"use client";

import { Crown, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./replay-passed-button.module.css";

export default function ReplayPassedButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function replay() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/discovery/replay-passes", { method: "POST" });
      const data = await response.json().catch(() => ({})) as { error?: string; restored?: number; plusRequired?: boolean };
      if (!response.ok) {
        if (data.plusRequired) {
          router.push("/app/plus");
          return;
        }
        setError(data.error || "We couldn’t replay your passed profiles.");
        return;
      }
      router.refresh();
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.plusLabel}><Crown size={14} strokeWidth={2} aria-hidden="true" /> TUNU+</div>
      <button type="button" className={styles.button} onClick={() => void replay()} disabled={loading}>
        <RotateCcw size={20} strokeWidth={2} aria-hidden="true" />
        <span>{loading ? "Checking…" : "Replay passed profiles"}</span>
      </button>
      <p>Take another look at women you passed before. If you’re on TUNU Free, we’ll show you how to unlock it.</p>
      {error ? <span className={styles.error}>{error}</span> : null}
    </div>
  );
}
