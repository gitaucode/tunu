"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./billing.module.css";

export default function ManageSubscription({ canCancel }: { canCancel: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"manage" | "cancel" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);

  async function openManagement() {
    if (loading) return;
    setLoading("manage");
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
      setLoading(null);
    }
  }

  async function cancelSubscription() {
    if (loading) return;
    setLoading("cancel");
    setError("");

    try {
      const response = await fetch("/api/billing/paystack/cancel", { method: "POST" });
      const data = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Could not cancel subscription.");
      }
      setCancelled(true);
      setConfirming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel subscription.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className={styles.manageBox}>
      <button type="button" onClick={() => void openManagement()} disabled={Boolean(loading)}>
        {loading === "manage" ? "Opening payment settings…" : "Manage payment method"}
      </button>

      {canCancel && !cancelled ? (
        confirming ? (
          <div className={styles.cancelConfirm}>
            <strong>Cancel automatic renewal?</strong>
            <small>You keep TUNU+ until your current paid period ends. You will not be charged again.</small>
            <div>
              <button type="button" className={styles.keepButton} onClick={() => setConfirming(false)} disabled={Boolean(loading)}>
                Keep subscription
              </button>
              <button type="button" className={styles.cancelButton} onClick={() => void cancelSubscription()} disabled={Boolean(loading)}>
                {loading === "cancel" ? "Cancelling…" : "Yes, cancel renewal"}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={styles.cancelButton} onClick={() => setConfirming(true)} disabled={Boolean(loading)}>
            Cancel subscription
          </button>
        )
      ) : null}

      {cancelled ? <span className={styles.cancelSuccess}>Automatic renewal cancelled. Your current TUNU+ access remains active until it expires.</span> : null}
      <small>Your payment details are handled securely. TUNU does not store your card number or PIN.</small>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
