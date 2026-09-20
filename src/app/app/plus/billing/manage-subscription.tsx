"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./billing.module.css";

type Props = {
  canCancel: boolean;
  status: string;
  accessUntil: string | null;
};

export default function ManageSubscription({ canCancel, status, accessUntil }: Props) {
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
        throw new Error(data?.error || "Could not turn off renewal.");
      }
      setCancelled(true);
      setConfirming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not turn off renewal.");
    } finally {
      setLoading(null);
    }
  }

  const manageLabel = status === "attention" ? "Update payment method" : "Manage subscription";

  return (
    <div className={styles.manageBox}>
      <button type="button" onClick={() => void openManagement()} disabled={Boolean(loading)}>
        {loading === "manage" ? "Opening…" : manageLabel}
      </button>

      {canCancel && !cancelled ? (
        confirming ? (
          <div className={styles.cancelConfirm}>
            <strong>Turn off automatic renewal?</strong>
            <small>
              {accessUntil
                ? `You’ll keep TUNU+ until ${accessUntil}. After that, you’ll move to TUNU Free.`
                : "You’ll keep TUNU+ until your current paid period ends."}
            </small>
            <div>
              <button type="button" className={styles.keepButton} onClick={() => setConfirming(false)} disabled={Boolean(loading)}>
                Keep renewal on
              </button>
              <button type="button" className={styles.cancelButton} onClick={() => void cancelSubscription()} disabled={Boolean(loading)}>
                {loading === "cancel" ? "Turning off…" : "Turn off renewal"}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={styles.cancelButton} onClick={() => setConfirming(true)} disabled={Boolean(loading)}>
            Turn off renewal
          </button>
        )
      ) : null}

      {cancelled ? (
        <span className={styles.cancelSuccess}>
          Renewal is off.{accessUntil ? ` You keep TUNU+ until ${accessUntil}.` : ""}
        </span>
      ) : null}

      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
