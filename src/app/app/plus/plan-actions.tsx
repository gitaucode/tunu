"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleX, CreditCard, RefreshCw, ShieldCheck, Smartphone, X } from "lucide-react";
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
  hasRecurringCard?: boolean;
  autoOpen?: boolean;
};

type ClaimResponse = {
  ok?: boolean;
  error?: string;
};

const FOCUSABLE = "button:not([disabled]), a[href], textarea, input, select, [tabindex]:not([tabindex='-1'])";

const PLANS: Record<PlanKey, {
  name: string;
  badge: string;
  price: string;
  period: string;
  cadence: string;
  perDay: string;
  save: string | null;
}> = {
  weekly: {
    name: "1 Week",
    badge: "TRY IT",
    price: "KES 450",
    period: "7 days",
    cadence: "week",
    perDay: "KES 64 / day",
    save: null,
  },
  monthly: {
    name: "1 Month",
    badge: "POPULAR",
    price: "KES 1,500",
    period: "30 days",
    cadence: "month",
    perDay: "KES 50 / day",
    save: null,
  },
  annual: {
    name: "1 Year",
    badge: "SAVE 22%",
    price: "KES 14,000",
    period: "365 days",
    cadence: "year",
    perDay: "KES 38 / day",
    save: "Save KES 4,000 vs monthly",
  },
};

function checkoutMode(plan: PlanKey, method: PaymentMethod): CheckoutMode {
  if (method === "card") return `card_${plan}` as CheckoutMode;
  if (plan === "weekly") return "mpesa_7d";
  if (plan === "monthly") return "mpesa_30d";
  return "mpesa_365d";
}

export function FreePlanAction({ plusActive = false }: { plusActive?: boolean }) {
  if (plusActive) {
    return <p className={styles.freePlanQuiet}>Always included with every TUNU account.</p>;
  }

  return (
    <Link href="/app/swipe" className={styles.freePlanQuiet} prefetch>
      Stay on Free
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
  hasRecurringCard = false,
  autoOpen = false,
}: PlusPlanActionProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<CheckoutMode | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>("monthly");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(hasRecurringCard ? "mpesa" : "card");

  const kenyaCheckout = countryCode === "KE" && billingReady;
  const planReadiness = useMemo(() => ({
    weekly: weeklyReady,
    monthly: monthlyReady,
    annual: annualReady,
  }), [weeklyReady, monthlyReady, annualReady]);

  const selected = PLANS[selectedPlan];
  const selectedMode = checkoutMode(selectedPlan, paymentMethod);
  const cardBlocked = paymentMethod === "card" && hasRecurringCard;
  const methodReady = !cardBlocked && (paymentMethod === "mpesa" || planReadiness[selectedPlan]);
  const busy = joining || Boolean(paying);
  const renewalLabel = selected.cadence === "week"
    ? "Renews weekly"
    : selected.cadence === "month"
      ? "Renews monthly"
      : "Renews yearly";

  useEffect(() => {
    if (autoOpen && kenyaCheckout) setOpen(true);
  }, [autoOpen, kenyaCheckout]);

  useEffect(() => {
    if (!open) return;

    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.classList.add("tunu-checkout-open");
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const root = dialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    window.setTimeout(() => {
      const closeButton = root?.querySelector<HTMLElement>(`.${styles.modalClose}`);
      closeButton?.focus();
    }, 0);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!busy) {
          event.preventDefault();
          setOpen(false);
        }
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const focusable = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
        .filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("tunu-checkout-open");
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, busy]);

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

  const checkoutCta = kenyaCheckout
    ? active
      ? hasRecurringCard
        ? "Add prepaid time"
        : "Extend or subscribe"
      : "Choose TUNU+"
    : rewardDays > 0
      ? `Get ${rewardDays} days free`
      : "Join waitlist";

  return (
    <>
      <div className={styles.activeActions}>
        {active ? <div className={styles.activeButton}>TUNU+ active</div> : null}
        {(kenyaCheckout || !active) ? (
          <button type="button" className={styles.plusPlanButton} onClick={() => setOpen(true)}>
            {checkoutCta}
          </button>
        ) : null}
        <Link href="/app/plus/billing" className={styles.billingLink}>Billing & payments</Link>
      </div>

      {open ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <section
            ref={dialogRef}
            className={`${styles.waitlistModal} ${kenyaCheckout ? styles.checkoutModal : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="plus-waitlist-title"
          >
            <button type="button" className={styles.modalClose} onClick={() => setOpen(false)} aria-label="Close" disabled={busy}>
              <X size={20} strokeWidth={2} />
            </button>

            {kenyaCheckout ? (
              <>
                <div className={styles.checkoutScroll}>
                  <header className={styles.checkoutHeader}>
                    <span className={styles.checkoutBrand}>TUNU<span>+</span></span>
                    <h2 id="plus-waitlist-title">
                      {active ? "Add more TUNU+ time" : <>Unlock more with <em>TUNU+</em></>}
                    </h2>
                    <p>{active
                      ? hasRecurringCard
                        ? "Your card subscription is already active. Add prepaid time with M-PESA or manage it from Billing."
                        : "Choose how long you want to extend your TUNU+ access."
                      : "See who likes you, discover more, and take more control."}</p>
                  </header>

                  <div className={styles.planScroller} role="listbox" aria-label="Choose a TUNU+ duration">
                    {(Object.keys(PLANS) as PlanKey[]).map((planKey) => {
                      const plan = PLANS[planKey];
                      const selectedNow = selectedPlan === planKey;
                      return (
                        <button
                          key={planKey}
                          type="button"
                          role="option"
                          aria-selected={selectedNow}
                          className={selectedNow ? styles.planOptionSelected : styles.planOption}
                          onClick={() => {
                            setSelectedPlan(planKey);
                            setError("");
                          }}
                          disabled={Boolean(paying)}
                        >
                          <span className={styles.planOptionTop}>
                            <em>{plan.badge}</em>
                            <span className={selectedNow ? styles.planCheck : styles.planRadio} aria-hidden="true">
                              {selectedNow ? <span className={styles.radioDot} /> : null}
                            </span>
                          </span>
                          <strong>{plan.name}</strong>
                          <b>{plan.price}</b>
                          <small>{plan.save || plan.perDay}</small>
                        </button>
                      );
                    })}
                  </div>

                  <section className={styles.paymentMethodSection}>
                    <div className={styles.paymentMethodHeader}>
                      <strong>Pay with</strong>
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
                        disabled={Boolean(paying) || hasRecurringCard}
                      >
                        <span className={styles.methodIcon}><CreditCard size={18} /></span>
                        <span><strong>Card</strong><small>{hasRecurringCard ? "Subscription active" : "Pay securely"}</small></span>
                        <span className={paymentMethod === "card" ? styles.paymentRadioSelected : styles.paymentRadio} aria-hidden="true">
                          {paymentMethod === "card" ? <span className={styles.radioDot} /> : null}
                        </span>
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
                        <span><strong>M-PESA</strong><small>Pay with M-PESA</small></span>
                        <span className={paymentMethod === "mpesa" ? styles.paymentRadioSelected : styles.paymentRadio} aria-hidden="true">
                          {paymentMethod === "mpesa" ? <span className={styles.radioDot} /> : null}
                        </span>
                      </button>
                    </div>
                  </section>
                </div>

                <footer className={styles.checkoutFooter}>
                  {cardBlocked ? (
                    <span className={styles.checkoutUnavailable}>
                      You already have a card subscription. Manage it from{" "}
                      <Link href="/app/plus/billing">Billing</Link>, or pay with M-PESA to add extra days.
                    </span>
                  ) : null}
                  {!cardBlocked && !methodReady ? <span className={styles.checkoutUnavailable}>This card plan is not configured yet.</span> : null}
                  {error ? <div className={styles.modalError} role="alert">{error}</div> : null}

                  <div className={styles.checkoutTrust} aria-label="Payment information">
                    <div><ShieldCheck size={19} /><span>Secure payments</span></div>
                    <div>
                      {paymentMethod === "card" ? <RefreshCw size={19} /> : <CheckCircle2 size={19} />}
                      <span>{paymentMethod === "card" ? renewalLabel : "One-time payment"}</span>
                    </div>
                    <div><CircleX size={19} /><span>{paymentMethod === "card" ? "Cancel anytime" : "No auto-renewal"}</span></div>
                  </div>

                  <button
                    type="button"
                    className={styles.checkoutContinue}
                    onClick={() => void checkout()}
                    disabled={Boolean(paying) || !methodReady}
                  >
                    {paying ? "Opening secure checkout…" : `Pay ${selected.price}`}
                  </button>
                  <small className={styles.checkoutLegal}>By continuing, you agree to TUNU’s Terms of Service and Privacy Policy.</small>
                </footer>
              </>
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
