"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart, X } from "lucide-react";
import styles from "../social.module.css";

const iconProps = { size: 16, strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };

export default function LikeBackButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"interest" | "pass" | null>(null);
  const [error, setError] = useState("");

  async function decide(action: "interest" | "pass") {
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
      setError(data.error || "Could not update this interest.");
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
      <button className={styles.secondary} type="button" onClick={() => decide("pass")} disabled={Boolean(loading)}><X {...iconProps} />{loading === "pass" ? "Passing…" : "Pass"}</button>
      <button className={styles.primary} type="button" onClick={() => decide("interest")} disabled={Boolean(loading)}><Heart {...iconProps} />{loading === "interest" ? "Matching…" : "Interested"}</button>
      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}
