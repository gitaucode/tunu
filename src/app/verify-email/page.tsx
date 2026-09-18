"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import styles from "../auth.module.css";

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const [fromSignUp, setFromSignUp] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmail(params.get("email") || "");
    setResent(params.get("sent") === "1");
    setFromSignUp(params.get("signup") === "1");
  }, []);

  async function resend() {
    if (!email || loading) return;
    setLoading(true);
    setError("");
    let result: Awaited<ReturnType<typeof authClient.sendVerificationEmail>>;
    try {
      result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/verify-email/success",
      });
    } catch {
      setError("We couldn’t connect to TUNU. Check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }

    if (result.error) {
      const status = Number(result.error.status || 0);
      setError(status === 429
        ? "Too many verification requests. Wait a few minutes before trying again."
        : "We could not send another verification email right now. Please try again.");
      return;
    }
    setResent(true);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/login" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
          <Link href="/login" className={styles.back}>Already verified? Log in</Link>
        </header>

        <section className={styles.card}>
          <div className={styles.authIcon}><MailCheck size={27} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" /></div>
          <p className={styles.eyebrow}>CHECK YOUR EMAIL</p>
          <h1>One quick check.</h1>
          <p className={styles.intro}>
            {fromSignUp ? (
              <>If we could create your account with those details, a verification link is on its way{email ? <> to <strong>{email}</strong></> : ""}. If you&apos;ve used TUNU before, try logging in instead.</>
            ) : (
              <>We sent a verification link{email ? <> to <strong>{email}</strong></> : " to your email"}. Open it to confirm your address and continue to your TUNU profile.</>
            )}
          </p>

          {resent ? <p className={styles.success}>If this address still needs verification, a new link is on its way. Verification links expire in one hour.</p> : null}
          {error ? <p className={styles.error}>{error}</p> : null}

          <div className={styles.authActions}>
            <button type="button" className={styles.primaryButton} onClick={resend} disabled={!email || loading}>
              {loading ? "Sending…" : "Resend verification email"}
            </button>
            <Link href="/login" className={styles.secondaryLink}>Back to login</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
