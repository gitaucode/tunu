"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Mail } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import styles from "../auth.module.css";

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim();
    if (!email || loading) return;

    setLoading(true);
    setError("");
    let result: Awaited<ReturnType<typeof authClient.requestPasswordReset>>;
    try {
      result = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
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
        ? "Too many reset requests. Wait a few minutes before trying again."
        : "We could not start the reset right now. Please try again.");
      return;
    }

    setSent(true);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/login" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
          <Link href="/login" className={styles.back}>Back to login</Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>PASSWORD RESET</p>
          <h1>{sent ? "Check your inbox." : "Find your way back in."}</h1>
          <p className={styles.intro}>
            {sent
              ? "If that email belongs to a TUNU account, we sent a secure password reset link. It expires in one hour."
              : "Enter the email you use for TUNU and we’ll send you a secure link to choose a new password."}
          </p>

          {sent ? (
            <div className={styles.authActions}>
              <Link href="/login" className={styles.primaryLink}>Back to login</Link>
              <button type="button" className={styles.textButton} onClick={() => setSent(false)}>Try another email</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className={styles.form}>
              <label>
                Email
                <span className={styles.fieldControl}>
                  <span className={styles.fieldIcon}><Mail aria-hidden="true" /></span>
                  <input className={styles.inputWithIcon} name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
                </span>
              </label>
              {error ? <p className={styles.error}>{error}</p> : null}
              <button type="submit" disabled={loading}>{loading ? "Sending…" : "Send reset link"}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
