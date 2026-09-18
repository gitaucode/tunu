"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { LockKeyhole, Mail, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { GoogleIcon } from "@/components/social-auth-icons";
import { checkPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import styles from "../auth.module.css";

export default function SignUpPage() {
  const router = useRouter();
  const eligibilityRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [errorAction, setErrorAction] = useState<"login" | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  const [password, setPassword] = useState("");
  const [eligible, setEligible] = useState(false);
  const passwordCheck = useMemo(() => checkPassword(password), [password]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const oauthError = url.searchParams.get("error");
    if (!oauthError) return;

    const description = url.searchParams.get("error_description") || "";
    const combined = `${oauthError} ${description}`.toLowerCase();

    if (/access_denied|cancel/.test(combined)) {
      setError("Google sign-up was cancelled. Try again when you’re ready.");
      setErrorAction(null);
    } else {
      setError("We couldn’t create your account with Google. If you’ve used TUNU before, try logging in instead.");
      setErrorAction("login");
    }

    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    url.searchParams.delete("error_uri");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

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

  async function handleGoogle() {
    if (!eligible) {
      setError("Confirm your eligibility below before continuing with Google.");
      setErrorAction(null);
      requestAnimationFrame(() => {
        eligibilityRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        eligibilityRef.current?.focus();
      });
      return;
    }
    if (loading || socialLoading) return;
    setError("");
    setErrorAction(null);
    setSocialLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/onboarding",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/signup",
        requestSignUp: true,
      });
      if (!result?.error) return;

      setSocialLoading(false);
      setError("We couldn’t create your account with Google. If you’ve used TUNU before, try logging in instead.");
      setErrorAction("login");
    } catch {
      setSocialLoading(false);
      setError("We couldn’t connect to Google. Check your connection and try again.");
      setErrorAction(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setErrorAction(null);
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
    let result: Awaited<ReturnType<typeof authClient.signUp.email>>;
    try {
      result = await authClient.signUp.email({
        name,
        email,
        password,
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
      if (status === 429) {
        setError("Too many signup attempts. Wait a moment and try again.");
        return;
      }
      setError("We couldn’t create your account with those details. If you’ve used TUNU before, try logging in instead.");
      setErrorAction("login");
      return;
    }

    const signUpData = result.data as { token?: string | null; user?: { emailVerified?: boolean } } | null;
    if (signUpData?.user?.emailVerified) {
      router.push("/verify-email/success");
    } else if (signUpData?.token) {
      router.push("/onboarding");
    } else {
      router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1&signup=1`);
    }
    router.refresh();
  }

  const busy = loading || socialLoading;

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/signup" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>JOIN TUNU</p>
          <h1>Make room for someone new.</h1>
          <p className={styles.intro}>Create your account first. We’ll build your dating profile together next.</p>

          <div className={styles.socialAuth}>
            <button type="button" className={styles.socialButton} onClick={() => void handleGoogle()} disabled={busy}>
              <span className={styles.providerMark}><GoogleIcon size={20} /></span>
              <span className={styles.socialButtonLabel}>{socialLoading ? "Connecting…" : "Continue with Google"}</span>
              <span className={styles.socialButtonMeta} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.divider}><span>or sign up with email</span></div>

          <form onSubmit={handleSubmit} className={styles.form}>
            <label>
              First name or display name
              <span className={styles.fieldControl}>
                <span className={styles.fieldIcon}><UserRound aria-hidden="true" /></span>
                <input className={styles.inputWithIcon} name="name" type="text" autoComplete="name" minLength={2} maxLength={40} placeholder="Your name" required />
              </span>
            </label>
            <label>
              Email
              <span className={styles.fieldControl}>
                <span className={styles.fieldIcon}><Mail aria-hidden="true" /></span>
                <input className={styles.inputWithIcon} name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
              </span>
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
                placeholder="Create a password"
                className={styles.inputWithIcon}
                wrapperClassName={styles.passwordWrap}
                buttonClassName={styles.visibilityButton}
                leadingIcon={<LockKeyhole aria-hidden="true" />}
                leadingIconClassName={styles.fieldIcon}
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

            {error ? (
              <div className={styles.error} role="alert">
                <span>{error}</span>
                {errorAction === "login" ? <Link className={styles.errorLink} href="/login">Log in instead</Link> : null}
              </div>
            ) : null}
            <button type="submit" disabled={busy}>{loading ? "Creating account…" : "Create account"}</button>
          </form>

          <div className={styles.authSwitchPanel}>
            <div className={styles.authSwitchCopy}>
              <strong>Already have an account?</strong>
              <span>Come back in and pick up where you left off.</span>
            </div>
            <Link href="/login" className={styles.authSwitchAction}>Log in</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
