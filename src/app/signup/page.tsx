"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { ArrowLeftIcon } from "@/components/directional-icons";
import { GoogleIcon } from "@/components/social-auth-icons";
import { checkPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import styles from "../auth.module.css";

type SocialProvider = "google" | "apple";

export default function SignUpPage() {
  const router = useRouter();
  const eligibilityRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<SocialProvider | null>(null);
  const [password, setPassword] = useState("");
  const [eligible, setEligible] = useState(false);
  const passwordCheck = useMemo(() => checkPassword(password), [password]);

  const passwordIssues = useMemo(() => {
    if (!password) return [];
    const issues: string[] = [];
    if (!passwordCheck.checks.length) issues.push(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
    if (!passwordCheck.checks.uppercase) issues.push("Add one uppercase letter");
    if (!passwordCheck.checks.lowercase) issues.push("Add one lowercase letter");
    if (!passwordCheck.checks.number) issues.push("Add one number");
    if (passwordCheck.checks.length && passwordCheck.checks.variety && !passwordCheck.checks.common) issues.push("Choose a less common password");
    if (!passwordCheck.checks.repeated) issues.push("Avoid repeating the same character many times");
    return issues;
  }, [password, passwordCheck]);

  async function handleSocial(provider: SocialProvider) {
    if (!eligible) {
      setError(`Confirm your eligibility below before continuing with ${provider === "google" ? "Google" : "Apple"}.`);
      requestAnimationFrame(() => {
        eligibilityRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        eligibilityRef.current?.focus();
      });
      return;
    }
    if (loading || socialLoading) return;
    setError("");
    setSocialLoading(provider);
    const result = await authClient.signIn.social({
      provider,
      callbackURL: "/onboarding",
      newUserCallbackURL: "/onboarding",
      errorCallbackURL: "/signup",
      requestSignUp: true,
    });
    if (result?.error) {
      setSocialLoading(null);
      setError(result.error.message || `${provider === "google" ? "Google" : "Apple"} sign-up is not available right now.`);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();

    if (!eligible) {
      setError("TUNU is currently for women aged 18 and over who date women.");
      eligibilityRef.current?.focus();
      return;
    }
    if (!passwordCheck.valid) {
      setError(passwordCheck.message || "Choose a stronger password.");
      return;
    }

    setLoading(true);
    const result = await authClient.signUp.email({
      name,
      email,
      password,
      callbackURL: "/verify-email/success",
    });

    if (result.error) {
      setLoading(false);
      const status = Number(result.error.status || 0);
      setError(status === 429 ? "Too many signup attempts. Wait a moment and try again." : result.error.message || "We could not create your account.");
      return;
    }

    setLoading(false);

    const signedUpUser = result.data?.user as { emailVerified?: boolean } | undefined;
    if (signedUpUser?.emailVerified) {
      router.push("/verify-email/success");
    } else {
      router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1`);
    }
    router.refresh();
  }

  const busy = loading || Boolean(socialLoading);

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/" className={styles.logo}>tunu<span>✳</span></Link>
          <Link href="/" className={styles.back}><ArrowLeftIcon size={13} /> Back to home</Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>JOIN TUNU</p>
          <h1>Make room for someone new.</h1>
          <p className={styles.intro}>Start with your account. We&apos;ll build your dating profile together next.</p>

          <div className={styles.socialAuth}>
            <button type="button" className={styles.socialButton} onClick={() => void handleSocial("google")} disabled={busy}>
              <span className={styles.providerMark}><GoogleIcon size={18} /></span>
              <span className={styles.socialButtonLabel}>{socialLoading === "google" ? "Connecting…" : "Continue with Google"}</span>
              <span className={styles.socialButtonMeta} aria-hidden="true" />
            </button>
            <button type="button" className={`${styles.socialButton} ${styles.socialButtonUnavailable}`} disabled aria-disabled="true">
              <span className={styles.providerWordmark}>Apple</span>
              <span className={styles.socialButtonLabel}>Continue with Apple</span>
              <span className={styles.socialButtonMeta}>Soon</span>
            </button>
          </div>

          <div className={styles.divider}><span>or use email</span></div>

          <form onSubmit={handleSubmit} className={styles.form}>
            <label>
              First name or display name
              <input name="name" type="text" autoComplete="name" minLength={2} maxLength={40} required />
            </label>
            <label>
              Email
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <PasswordInput
                name="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                maxLength={PASSWORD_MAX_LENGTH}
                value={password}
                onChange={setPassword}
                wrapperClassName={styles.passwordWrap}
                buttonClassName={styles.visibilityButton}
              />
            </label>
            {password ? (
              <div className={`${styles.passwordHint} ${passwordCheck.valid ? styles.passwordHintValid : ""}`} aria-live="polite">
                {passwordCheck.valid ? (
                  <span className={styles.passwordGood}>Password looks good.</span>
                ) : (
                  <>
                    <span>Fix these before continuing:</span>
                    <div className={styles.passwordIssues}>
                      {passwordIssues.map((issue) => <span key={issue} className={styles.passwordIssue}>{issue}</span>)}
                    </div>
                  </>
                )}
              </div>
            ) : null}

            <label className={`${styles.check} ${styles.eligibilityCheck}`}>
              <input ref={eligibilityRef} type="checkbox" checked={eligible} onChange={(event) => setEligible(event.target.checked)} />
              <span>I confirm that I am a woman, I am at least 18 years old, and I am joining TUNU to date women.</span>
            </label>

            {error ? <p className={styles.error}>{error}</p> : null}
            <button type="submit" disabled={busy}>{loading ? "Creating account…" : "Create account"}</button>
          </form>

          <p className={styles.switch}>Already have an account? <Link href="/login">Log in</Link></p>
        </section>
      </div>
    </main>
  );
}
