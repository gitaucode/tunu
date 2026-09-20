"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PlusUpgradeNudge from "../plus-upgrade-nudge";
import styles from "./replay-passed-button.module.css";

export default function ReplayPassedButton({ plusActive }: { plusActive: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [upgradeNudgeOpen, setUpgradeNudgeOpen] = useState(false);

  async function replay() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/discovery/replay-passes", { method: "POST" });
      const data = await response.json().catch(() => ({})) as { error?: string; restored?: number };
      if (!response.ok) {
        setError(data.error || "We couldn’t replay your passed profiles.");
        return;
      }
      if (!Number(data.restored || 0)) {
        setError("You don’t have any passed profiles to replay yet.");
        return;
      }
      router.refresh();
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!plusActive) {
    return (
      <div className={styles.wrap}>
        <button type="button" className={styles.button} onClick={() => setUpgradeNudgeOpen(true)}>
          <RotateCcw size={20} strokeWidth={2} aria-hidden="true" />
          <span>Replay passed profiles</span>
        </button>
        <p>Take another look at women you passed before.</p>
        <PlusUpgradeNudge
          open={upgradeNudgeOpen}
          onClose={() => setUpgradeNudgeOpen(false)}
          title="Revisit profiles you passed"
          description="Replay brings passed profiles back into your deck so you can take another look. It is included with TUNU+."
        />
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.button} onClick={() => void replay()} disabled={loading}>
        <RotateCcw size={20} strokeWidth={2} aria-hidden="true" />
        <span>{loading ? "Replaying…" : "Replay passed profiles"}</span>
      </button>
      <p>Take another look at women you passed before.</p>
      {error ? <span className={styles.error}>{error}</span> : null}
    </div>
  );
}
