"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditCard, Smartphone, X } from "lucide-react";
import SuccessIcon from "@/components/success-icon";
import styles from "./plus.module.css";

type CheckoutMode =
  | "card_weekly"
  | "card_monthly"
  | "card_annual"
  | "mpesa_7d"
  | "mpesa_30d"
  | "mpesa_365d";

type PlusPlanActionProps = {
  active: boolean;
  email: string;
  rewardDays: number;
  countryCode: string;
  billingReady: boolean;
  weeklyReady: boolean;
  monthlyReady: boolean;
  annualReady: boolean;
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

export function PlusPlanAction({
  active,
  email,
  rewardDays,
  countryCode,
  billingReady,
  weeklyReady,
  monthlyReady,
  annualReady,
}: PlusPlanActionProps) {
  const [open, setOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<CheckoutMode | null>(null);

  async function checkout(mode: CheckoutMode) {
    if (paying) return;
    setPaying(mode);
    setError("");

    try {
      const response = await fetch("/api/billing/paystack/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = await response.json().catch(() => null) as { authorizationUrl?: string; error?: string } | null;
      if (!response.ok || !data?.authorizationUrl) {
        throw new Error(data?.error || "Could not start checkout.");
      }
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout.");
      setPaying(null);
    }
  }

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
    return (
      <div className={styles.activeActions}>
        <div className={styles.activeButton}>TUNU+ active</div>
        <Link href="/app/plus/billing" className={styles.billingLink}>Billing & payments</Link>
      </div>
    );
  }

  const kenyaCheckout = countryCode === "KE" && billingReady;

  return (
    <>
      <button type="button" className={styles.plusPlanButton} onClick={() => setOpen(true)}>
        {kenyaCheckout ? "Choose TUNU+" : rewardDays > 0 ? `Get ${rewardDays} days free` : "Join waitlist"}
      </button>

      {open ? (
        <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !joining && !paying) setOpen(false);
        }}>
          <section className={styles.waitlistModal} role="dialog" aria-modal="true" aria-labelledby="plus-waitlist-title">
            <button type="button" className={styles.modalClose} onClick={() => setOpen(false)} aria-label="Close" disabled={joining || Boolean(paying)}>
              <X size={20} strokeWidth={2} />
            </button>

            {kenyaCheckout ? (
              <div className={styles.modalBody}>
                <span className={styles.modalEyebrow}>CHOOSE YOUR TUNU+ PLAN</span>
                <h2 id="plus-waitlist-title">How long do you want TUNU+?</h2>
                <p>Use a card for automatic renewal, or choose M-PESA for prepaid access with no automatic renewal.</p>

                <div className={styles.paymentSection}>
                  <div className={styles.paymentSectionTitle}>
                    <CreditCard size={17} />
                    <span><strong>Card subscription</strong><small>Renews automatically</small></span>
                  </div>
                  <div className={styles.paymentChoices}>
                    <button type="button" onClick={() => void checkout("card_weekly")} disabled={Boolean(paying) || !weeklyReady}>
                      <span>
                        <strong>Weekly <em>TRY IT</em></strong>
                        <small>Just testing the waters? Full TUNU+ for 7 days.</small>
                      </span>
                      <b>KES 450</b>
                    </button>
                    <button type="button" onClick={() => void checkout("card_monthly")} disabled={Boolean(paying) || !monthlyReady}>
                      <span>
                        <strong>Monthly <em>MOST POPULAR</em></strong>
                        <small>Flexible access for regular dating.</small>
                      </span>
                      <b>KES 1,500</b>
                    </button>
                    <button type="button" onClick={() => void checkout("card_annual")} disabled={Boolean(paying) || !annualReady}>
                      <span>
                        <strong>Annual <em>BEST VALUE</em></strong>
                        <small>Stay on TUNU+ for the year and save more.</small>
                      </span>
                      <b>KES 14,000</b>
                    </button>
                  </div>
                </div>

                <div className={styles.paymentSection}>
                  <div className={styles.paymentSectionTitle}>
                    <Smartphone size={17} />
                    <span><strong>M-PESA prepaid</strong><small>No automatic renewal</small></span>
                  </div>
                  <div className={styles.paymentChoices}>
                    <button type="button" onClick={() => void checkout("mpesa_7d")} disabled={Boolean(paying)}>
                      <span><strong>7 days</strong><small>Try TUNU+ with less commitment.</small></span>
                      <b>KES 450</b>
                    </button>
                    <button type="button" onClick={() => void checkout("mpesa_30d")} disabled={Boolean(paying)}>
                      <span><strong>30 days</strong><small>One month of full TUNU+ access.</small></span>
                      <b>KES 1,500</b>
                    </button>
                    <button type="button" onClick={() => void checkout("mpesa_365d")} disabled={Boolean(paying)}>
                      <span><strong>365 days</strong><small>The best prepaid value for the year.</small></span>
                      <b>KES 14,000</b>
                    </button>
                  </div>
                </div>

                <small>
                  {paying ? "Opening secure Paystack checkout…" : "Payments are processed by Paystack. TUNU never receives your card PIN or M-PESA PIN."}
                </small>
                {error ? <div className={styles.modalError} role="alert">{error}</div> : null}
              </div>
            ) : success ? (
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
