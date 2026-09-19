"use client";

import Link from "next/link";
import BrandWordmark from "@/components/brand-wordmark";
import BrandWordmark from "@/components/brand-wordmark";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { checkPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import styles from "../auth.module.css";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [invalidToken, setInvalidToken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const passwordCheck = useMemo(() => checkPassword(password), [password]);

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

    if (!passwordCheck.valid) {
      setError(passwordCheck.message || "Choose a stronger password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    setError("");
    let result: Awaited<ReturnType<typeof authClient.resetPassword>>;
    try {
      result = await authClient.resetPassword({ newPassword: password, token });
    } catch {
      setError("We couldn’t connect to TUNU. Check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }

    if (result.error) {
      const status = Number(result.error.status || 0);
      setError(status === 429 ? "Too many attempts. Wait a moment and try again." : "This reset link is no longer valid. Request a new one.");
      return;
    }

    setComplete(true);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/login" className={styles.logo} aria-label="TUNU">
            <BrandWordmark width={136} />
          </Link>
          <Link href="/login" className={styles.back}>Back to login</Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>NEW PASSWORD</p>
          <h1>{complete ? "You’re back in control." : invalidToken ? "That link has expired." : "Choose a new password."}</h1>
          <p className={styles.intro}>
            {complete
              ? "Your TUNU password has been updated. For your security, your other sessions have been signed out."
              : invalidToken
                ? "Password reset links are single-use and expire after one hour. Request a fresh link to continue."
                : `Use at least ${PASSWORD_MIN_LENGTH} characters and a password you do not use elsewhere.`}
          </p>

          {complete ? (
            <Link href="/login" className={styles.primaryLink}>Log in with new password</Link>
          ) : invalidToken ? (
            <Link href="/forgot-password" className={styles.primaryLink}>Request a new link</Link>
          ) : (
            <form onSubmit={handleSubmit} className={styles.form}>
              <label>
                New password
                <PasswordInput
                  name="password"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={password}
                  onChange={setPassword}
                  placeholder="Create a new password"
                  className={styles.inputWithIcon}
                  wrapperClassName={styles.passwordWrap}
                  buttonClassName={styles.visibilityButton}
                  leadingIcon={<LockKeyhole aria-hidden="true" />}
                  leadingIconClassName={styles.fieldIcon}
                />
              </label>
              <div className={styles.passwordHint} aria-live="polite">
                <span>Strong password requirements</span>
                <div className={styles.passwordChecks}>
                  <span className={passwordCheck.checks.length ? styles.passwordCheckDone : styles.passwordCheck}>{PASSWORD_MIN_LENGTH}+ characters</span>
                  <span className={passwordCheck.checks.variety ? styles.passwordCheckDone : styles.passwordCheck}>3 character types</span>
                  <span className={passwordCheck.checks.common ? styles.passwordCheckDone : styles.passwordCheck}>Not a common password</span>
                  <span className={passwordCheck.checks.repeated ? styles.passwordCheckDone : styles.passwordCheck}>No long repeats</span>
                </div>
              </div>
              <label>
                Confirm new password
                <PasswordInput
                  name="confirmPassword"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Repeat your new password"
                  className={styles.inputWithIcon}
                  wrapperClassName={styles.passwordWrap}
                  buttonClassName={styles.visibilityButton}
                  leadingIcon={<LockKeyhole aria-hidden="true" />}
                  leadingIconClassName={styles.fieldIcon}
                />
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
