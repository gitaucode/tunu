"use client";

import { useState } from "react";
import styles from "../social.module.css";

export default function PhotoAccessButton({ userId, initialAllowed }: { userId: string; initialAllowed: boolean }) {
  const [allowed, setAllowed] = useState(initialAllowed);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (saving) return;
    const next = !allowed;
    setSaving(true);
    setError("");
    const response = await fetch("/api/photo-access", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ viewerUserId: userId, allow: next }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setSaving(false);
    if (!response.ok) {
      setError(data.error || "Could not update photo access.");
      return;
    }
    setAllowed(next);
  }

  return (
    <div className={styles.photoShareControl}>
      <div><strong>Private photo</strong><span>{allowed ? "Shared with this match" : "Hidden until you share it"}</span></div>
      <button type="button" className={`${styles.miniSwitch} ${allowed ? styles.miniSwitchOn : ""}`} onClick={toggle} aria-pressed={allowed} disabled={saving}><span /></button>
      {error ? <em>{error}</em> : null}
    </div>
  );
}
