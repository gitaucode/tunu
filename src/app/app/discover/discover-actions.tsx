"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./discover.module.css";

export default function DiscoverActions({ targetUserId }: { targetUserId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"like" | "pass" | null>(null);
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState("");

  async function act(action: "like" | "pass") {
    if (loading) return;
    setLoading(action);
    setError("");
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action }),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "That action could not be completed.");
      return;
    }

    if (data.matched) {
      setMatched(true);
      return;
    }

    router.refresh();
  }

  if (matched) {
    return (
      <div className={styles.matchNotice}>
        <span>✳</span>
        <div><strong>It&apos;s a match.</strong><p>You can start a conversation now.</p></div>
        <button onClick={() => router.push("/app/messages")}>Message</button>
      </div>
    );
  }

  return (
    <>
      <div className={styles.actions}>
        <button aria-label="Pass" className={styles.pass} onClick={() => act("pass")} disabled={Boolean(loading)}>{loading === "pass" ? "…" : "×"}</button>
        <button aria-label="Like" className={styles.like} onClick={() => act("like")} disabled={Boolean(loading)}>{loading === "like" ? "…" : "♥"}</button>
      </div>
      {error ? <p className={styles.actionError}>{error}</p> : null}
    </>
  );
}
