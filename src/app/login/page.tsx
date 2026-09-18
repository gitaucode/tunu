"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { LockKeyhole, Mail } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { GoogleIcon } from "@/components/social-auth-icons";
import styles from "../auth.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [errorAction, setErrorAction] = useState<"signup" | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const oauthError = url.searchParams.get("error");
    if (!oauthError) return;

    const description = url.searchParams.get("error_description") || "";
    const combined = `${oauthError} ${description}`.toLowerCase();

    if (/access_denied|cancel/.test(combined)) {
      setError("Google sign-in was cancelled. Try again when you’re ready.");
      setErrorAction(null);
    } else {
      setError("We couldn’t log you in with Google. Try again, or create an account if you’re new to TUNU.");
      setErrorAction("signup");
    }

    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    url.searchParams.delete("error_uri");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  async function handleGoogle() {
    if (loading || socialLoading) return;
    setError("");
    setErrorAction(null);
    setSocialLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/app/swipe",
        newUserCallbackURL: "/onboarding",
        errorCallbackURL: "/login",
        requestSignUp: false,
      });
      if (!result?.error) return;

      setSocialLoading(false);
      setError("We couldn’t log you in with Google. Try again, or create an account if you’re new to TUNU.");
      setErrorAction("signup");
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
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    setLoading(true);
    let result: Awaited<ReturnType<typeof authClient.signIn.email>>;
    try {
      result = await authClient.signIn.email({ email, password });
    } catch {
      setError("We couldn’t connect to TUNU. Check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }

    if (result.error) {
      const status = Number(result.error.status || 0);
      const message = result.error.message || "";
      if (/verif/i.test(message)) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1`);
        return;
      }
      if (status === 429) {
        setError("Too many login attempts. Wait a moment and try again.");
        return;
      }
      setError("We couldn’t log you in. Check your email and password, or create an account if you’re new to TUNU.");
      setErrorAction("signup");
      return;
    }

    router.push("/app/swipe");
    router.refresh();
  }

  const busy = loading || socialLoading;

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/login" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
        </header>

        <section className={styles.card}>
          <p className={styles.eyebrow}>WELCOME BACK</p>
          <h1>Good to see you again.</h1>
          <p className={styles.intro}>Log in and pick up where you left off.</p>

          <div className={styles.socialAuth}>
            <button type="button" className={styles.socialButton} onClick={() => void handleGoogle()} disabled={busy}>
              <span className={styles.providerMark}><GoogleIcon size={20} /></span>
              <span className={styles.socialButtonLabel}>{socialLoading ? "Connecting…" : "Continue with Google"}</span>
              <span className={styles.socialButtonMeta} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.divider}><span>or log in with email</span></div>

          <form onSubmit={handleSubmit} className={styles.form}>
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
                autoComplete="current-password"
                placeholder="Enter your password"
                className={styles.inputWithIcon}
                wrapperClassName={styles.passwordWrap}
                buttonClassName={styles.visibilityButton}
                leadingIcon={<LockKeyhole aria-hidden="true" />}
                leadingIconClassName={styles.fieldIcon}
              />
            </label>
            <div className={styles.passwordMeta}><Link href="/forgot-password">Forgot password?</Link></div>
            {error ? (
              <div className={styles.error} role="alert">
                <span>{error}</span>
                {errorAction === "signup" ? <Link className={styles.errorLink} href="/signup">Create an account</Link> : null}
              </div>
            ) : null}
            <button type="submit" disabled={busy}>{loading ? "Logging in…" : "Log in"}</button>
          </form>

          <div className={styles.authSwitchPanel}>
            <div className={styles.authSwitchCopy}>
              <strong>New to TUNU?</strong>
              <span>It’s quick and easy to get started.</span>
            </div>
            <Link href="/signup" className={styles.authSwitchAction}>Create an account</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
