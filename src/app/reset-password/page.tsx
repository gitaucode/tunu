"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { ArrowLeftIcon } from "@/components/directional-icons";
import styles from "../auth.module.css";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [invalidToken, setInvalidToken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextToken = params.get("token") || "";
    const tokenError = params.get("error");
    setToken(nextToken);
    setInvalidToken(Boolean(tokenError) || !nextToken);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || loading) return;

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    setError("");
    const result = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);

    if (result.error) {
      setError(result.error.message || "This reset link is no longer valid. Request a new one.");
      return;
    }

    setComplete(true);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/" className={styles.logo}>violet<span>✳</span></Link>
          <Link href="/login" className={styles.back}><ArrowLeftIcon size={13} /> Back to login</Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>NEW PASSWORD</p>
          <h1>{complete ? "You’re back in control." : invalidToken ? "That link has expired." : "Choose a new password."}</h1>
          <p className={styles.intro}>
            {complete
              ? "Your Violet password has been updated. For your security, your other sessions have been signed out."
              : invalidToken
                ? "Password reset links are single-use and expire after one hour. Request a fresh link to continue."
                : "Make it something only you know. Your new password must be at least 8 characters."}
          </p>

          {complete ? (
            <Link href="/login" className={styles.primaryLink}>Log in with new password</Link>
          ) : invalidToken ? (
            <Link href="/forgot-password" className={styles.primaryLink}>Request a new link</Link>
          ) : (
            <form onSubmit={handleSubmit} className={styles.form}>
              <label>
                New password
                <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
              </label>
              <label>
                Confirm new password
                <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
              </label>
              {error ? <p className={styles.error}>{error}</p> : null}
              <button type="submit" disabled={loading}>{loading ? "Updating…" : "Update password"}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
