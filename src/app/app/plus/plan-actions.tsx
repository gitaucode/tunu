"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, CreditCard, Smartphone, X } from "lucide-react";
import SuccessIcon from "@/components/success-icon";
import styles from "./plus.module.css";

type PlanKey = "weekly" | "monthly" | "annual";
type PaymentMethod = "card" | "mpesa";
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

const PLANS: Record<PlanKey, {
  name: string;
  badge: string;
  price: string;
  period: string;
  description: string;
}> = {
  weekly: {
    name: "1 Week",
    badge: "TRY IT",
    price: "KES 450",
    period: "7 days",
    description: "Just testing the waters? Start here.",
  },
  monthly: {
    name: "1 Month",
    badge: "MOST POPULAR",
    price: "KES 1,500",
    period: "30 days",
    description: "Flexible access for regular dating.",
  },
  annual: {
    name: "1 Year",
    badge: "BEST VALUE",
    price: "KES 14,000",
    period: "365 days",
    description: "Stay on TUNU+ for the year and save more.",
  },
};

function checkoutMode(plan: PlanKey, method: PaymentMethod): CheckoutMode {
  if (method === "card") return `card_${plan}` as CheckoutMode;
  if (plan === "weekly") return "mpesa_7d";
  if (plan === "monthly") return "mpesa_30d";
  return "mpesa_365d";
}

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
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>("monthly");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");

  const planReadiness = useMemo(() => ({
    weekly: weeklyReady,
    monthly: monthlyReady,
    annual: annualReady,
  }), [weeklyReady, monthlyReady, annualReady]);

  const selected = PLANS[selectedPlan];
  const selectedMode = checkoutMode(selectedPlan, paymentMethod);
  const methodReady = paymentMethod === "mpesa" || planReadiness[selectedPlan];

  async function checkout() {
    if (paying || !methodReady) return;
    setPaying(selectedMode);
    setError("");

    try {
      const response = await fetch("/api/billing/paystack/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: selectedMode }),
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
          <section
            className={`${styles.waitlistModal} ${kenyaCheckout ? styles.checkoutModal : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="plus-waitlist-title"
          >
            <button type="button" className={styles.modalClose} onClick={() => setOpen(false)} aria-label="Close" disabled={joining || Boolean(paying)}>
              <X size={20} strokeWidth={2} />
            </button>

            {kenyaCheckout ? (
              <div className={styles.checkoutBody}>
                <header className={styles.checkoutHeader}>
                  <span className={styles.modalEyebrow}>TUNU+</span>
                  <h2 id="plus-waitlist-title">Choose your TUNU+ plan</h2>
                  <p>Pick how long you want full TUNU+ access.</p>
                </header>

                <div className={styles.planScroller} aria-label="Choose a TUNU+ duration">
                  {(Object.keys(PLANS) as PlanKey[]).map((planKey) => {
                    const plan = PLANS[planKey];
                    const selectedNow = selectedPlan === planKey;
                    return (
                      <button
                        key={planKey}
                        type="button"
                        className={selectedNow ? styles.planOptionSelected : styles.planOption}
                        aria-pressed={selectedNow}
                        onClick={() => {
                          setSelectedPlan(planKey);
                          setError("");
                        }}
                        disabled={Boolean(paying)}
                      >
                        <span className={styles.planOptionTop}>
                          <em>{plan.badge}</em>
                          <span className={selectedNow ? styles.planCheck : styles.planRadio} aria-hidden="true">
                            {selectedNow ? <Check size={15} /> : null}
                          </span>
                        </span>
                        <strong>{plan.name}</strong>
                        <small>{plan.description}</small>
                        <b>{plan.price}</b>
                      </button>
                    );
                  })}
                </div>

                <section className={styles.includedBox}>
                  <span>Included with TUNU+</span>
                  <div><Check size={16} />See who likes you before matching</div>
                  <div><Check size={16} />Advanced discovery filters</div>
                  <div><Check size={16} />New premium controls as they launch</div>
                </section>

                <section className={styles.paymentMethodSection}>
                  <div className={styles.paymentMethodHeader}>
                    <strong>How would you like to pay?</strong>
                    <span>{selected.price} for {selected.period}</span>
                  </div>

                  <div className={styles.paymentMethodChoices}>
                    <button
                      type="button"
                      className={paymentMethod === "card" ? styles.paymentMethodSelected : styles.paymentMethod}
                      aria-pressed={paymentMethod === "card"}
                      onClick={() => {
                        setPaymentMethod("card");
                        setError("");
                      }}
                      disabled={Boolean(paying)}
                    >
                      <span className={styles.methodIcon}><CreditCard size={18} /></span>
                      <span><strong>Card</strong><small>Renews automatically</small></span>
                      <i>{paymentMethod === "card" ? "Selected" : "Choose"}</i>
                    </button>

                    <button
                      type="button"
                      className={paymentMethod === "mpesa" ? styles.paymentMethodSelected : styles.paymentMethod}
                      aria-pressed={paymentMethod === "mpesa"}
                      onClick={() => {
                        setPaymentMethod("mpesa");
                        setError("");
                      }}
                      disabled={Boolean(paying)}
                    >
                      <span className={styles.methodIcon}><Smartphone size={18} /></span>
                      <span><strong>M-PESA</strong><small>One-time payment</small></span>
                      <i>{paymentMethod === "mpesa" ? "Selected" : "Choose"}</i>
                    </button>
                  </div>
                </section>

                <footer className={styles.checkoutFooter}>
                  <p>
                    {paymentMethod === "card"
                      ? `Renews every ${selected.period === "7 days" ? "week" : selected.period === "30 days" ? "month" : "year"} until cancelled.`
                      : "One-time payment. No automatic renewal."}
                  </p>
                  {!methodReady ? <span className={styles.checkoutUnavailable}>This card plan is not configured yet.</span> : null}
                  {error ? <div className={styles.modalError} role="alert">{error}</div> : null}
                  <button
                    type="button"
                    className={styles.checkoutContinue}
                    onClick={() => void checkout()}
                    disabled={Boolean(paying) || !methodReady}
                  >
                    {paying ? "Opening Paystack…" : `Continue for ${selected.price}`}
                  </button>
                  <small>Secure checkout by Paystack. TUNU never receives your card PIN or M-PESA PIN.</small>
                </footer>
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
