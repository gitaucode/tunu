"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../social.module.css";

export default function LikeBackButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"like" | "pass" | null>(null);
  const [error, setError] = useState("");

  async function decide(action: "like" | "pass") {
    if (loading) return;
    setLoading(action);
    setError("");
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: userId, action }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "Could not update this like.");
      return;
    }

    if (data.matched) {
      router.push("/app/matches");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.decisionWrap}>
      <button className={styles.secondary} type="button" onClick={() => decide("pass")} disabled={Boolean(loading)}>{loading === "pass" ? "Dismissing…" : "Not for me"}</button>
      <button className={styles.primary} type="button" onClick={() => decide("like")} disabled={Boolean(loading)}>{loading === "like" ? "Matching…" : "Like back"}</button>
      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}
