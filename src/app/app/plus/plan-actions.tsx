"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import SuccessIcon from "@/components/success-icon";
import styles from "./plus.module.css";

type PlusPlanActionProps = {
  active: boolean;
  email: string;
  rewardDays: number;
};

type ClaimResponse = {
  ok?: boolean;
  error?: string;
};

export function FreePlanAction() {
  return (
    <Link href="/app/swipe" className={styles.freePlanButton} prefetch>
      Continue with Free
    </Link>
  );
}

export function PlusPlanAction({ active, email, rewardDays }: PlusPlanActionProps) {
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

  if (active) {
    return <div className={styles.activeButton}>TUNU+ active</div>;
  }

  return (
    <>
      <button type="button" className={styles.plusPlanButton} onClick={() => setOpen(true)}>
        {rewardDays > 0 ? `Get ${rewardDays} days free` : "Join waitlist"}
      </button>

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
                <h2 id="plus-waitlist-title">{rewardDays > 0 ? `You earned ${rewardDays} days of TUNU+` : "You’re on the TUNU+ waitlist"}</h2>
                <p>{rewardDays > 0 ? `Thanks for joining the waitlist. Your complimentary ${rewardDays} days are now active.` : "Thanks for joining the waitlist. We’ll let you know when subscriptions launch."}</p>
                <div className={styles.rewardSummary}>
                  <strong>{rewardDays > 0 ? `${rewardDays} days free` : "Waitlist joined"}</strong>
                  <span>No card. No payment required.</span>
                </div>
                <Link href="/app/swipe" className={styles.modalPrimary} prefetch>
                  {rewardDays > 0 ? "Start using TUNU+" : "Back to TUNU"}
                </Link>
              </div>
            ) : (
              <div className={styles.modalBody}>
                <span className={styles.modalEyebrow}>TUNU+ BETA</span>
                <h2 id="plus-waitlist-title">TUNU+ is still in beta</h2>
                <p>We&apos;re getting subscriptions ready. Join the TUNU+ waitlist and {rewardDays > 0 ? <>you&apos;ll earn <strong>{rewardDays} days of TUNU+ free</strong> for being here early.</> : <>we&apos;ll let you know when TUNU+ subscriptions launch.</>}</p>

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
