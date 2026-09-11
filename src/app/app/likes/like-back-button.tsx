"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../social.module.css";

export default function LikeBackButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function likeBack() {
    setLoading(true);
    setError("");
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: userId, action: "like" }),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "Could not like this profile.");
      return;
    }

    if (data.matched) router.push("/app/matches");
    else router.refresh();
  }

  return (
    <>
      <button className={styles.primary} type="button" onClick={likeBack} disabled={loading}>{loading ? "Matching…" : "Like back"}</button>
      {error ? <p className={styles.error}>{error}</p> : null}
    </>
  );
}
