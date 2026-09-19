"use client";

import { useState } from "react";
import styles from "./billing.module.css";

export default function ManageSubscription() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function openManagement() {
    if (loading) return;
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/billing/paystack/manage", { method: "POST" });
      const data = await response.json().catch(() => null) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) {
        throw new Error(data?.error || "Could not open subscription management.");
      }
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open subscription management.");
      setLoading(false);
    }
  }

  return (
    <div className={styles.manageBox}>
      <button type="button" onClick={() => void openManagement()} disabled={loading}>
        {loading ? "Opening Paystack…" : "Manage card subscription"}
      </button>
      <small>Update your card or cancel automatic renewal securely on Paystack.</small>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
