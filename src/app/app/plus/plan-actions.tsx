"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import SuccessIcon from "@/components/success-icon";
import styles from "./plus.module.css";

type PlanActionsProps = {
  active: boolean;
  email: string;
};

type ClaimResponse = {
  ok?: boolean;
  newlyClaimed?: boolean;
  rewardDays?: number;
  email?: string;
  error?: string;
};

export default function PlanActions({ active, email }: PlanActionsProps) {
  const [open, setOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function joinWaitlist() {
    if (joining) return;
    setJoining(true);
    setError("");

    try {
      const response = await fetch("/api/plus/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await response.json().catch(() => null) as ClaimResponse | null;
      if (!response.ok) throw new Error(data?.error || "Could not join the waitlist.");
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join the waitlist.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <>
      <div className={styles.freeActionWrap}>
        <Link href="/app/swipe" className={styles.freePlanButton} prefetch>
          Continue with Free
        </Link>
      </div>

      <div className={styles.plusActionWrap}>
        {active ? (
          <div className={styles.activeButton}>TUNU+ active</div>
        ) : (
          <button type="button" className={styles.plusPlanButton} onClick={() => setOpen(true)}>
            Get 1 month free
          </button>
        )}
      </div>

      {open ? (
        <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !joining) setOpen(false);
        }}>
          <section className={styles.waitlistModal} role="dialog" aria-modal="true" aria-labelledby="plus-waitlist-title">
            <button type="button" className={styles.modalClose} onClick={() => setOpen(false)} aria-label="Close" disabled={joining}>
              <X size={20} strokeWidth={2} />
            </button>

            {success ? (
              <div className={styles.successState}>
                <SuccessIcon className={styles.rewardSuccessIcon} title="Success" />
                <span className={styles.modalEyebrow}>TUNU+ BETA</span>
                <h2 id="plus-waitlist-title">You earned 1 month of TUNU+</h2>
                <p>Thanks for joining the waitlist. Your complimentary 30 days are now active.</p>
                <div className={styles.rewardSummary}>
                  <strong>30 days free</strong>
                  <span>No card. No payment required.</span>
                </div>
                <Link href="/app/swipe" className={styles.modalPrimary} prefetch>
                  Start using TUNU+
                </Link>
              </div>
            ) : (
              <div className={styles.modalBody}>
                <span className={styles.modalEyebrow}>TUNU+ BETA</span>
                <h2 id="plus-waitlist-title">TUNU+ is still in beta</h2>
                <p>We&apos;re getting subscriptions ready. Join the TUNU+ waitlist and you&apos;ll earn <strong>1 month of TUNU+ free</strong> for being here early.</p>

                <div className={styles.emailBox}>
                  <span>WAITLIST EMAIL</span>
                  <strong>{email}</strong>
                </div>

                <button type="button" className={styles.modalPrimary} onClick={() => void joinWaitlist()} disabled={joining}>
                  {joining ? "Joining…" : "Join waitlist"}
                </button>
                <small>We&apos;ll use this email to let you know when TUNU+ subscriptions launch.</small>
                {error ? <div className={styles.modalError} role="alert">{error}</div> : null}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}
