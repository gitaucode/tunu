"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Undo2 } from "lucide-react";
import styles from "./likes.module.css";

export default function WithdrawInterestButton({ userId, displayName }: { userId: string; displayName: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    if (loading) return;
    if (!window.confirm(`Withdraw your interest in ${displayName}?`)) return;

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

    router.refresh();
  }

  return (
    <div className={styles.withdrawWrap}>
      <button type="button" className={styles.withdrawButton} onClick={withdraw} disabled={loading}>
        <Undo2 size={15} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
        {loading ? "Withdrawing…" : "Withdraw interest"}
      </button>
      {error ? <p className={styles.withdrawError}>{error}</p> : null}
    </div>
  );
}
