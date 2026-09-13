"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { ArrowLeftIcon } from "@/components/directional-icons";
import { GoogleIcon } from "@/components/social-auth-icons";
import styles from "../auth.module.css";

type SocialProvider = "google" | "apple";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<SocialProvider | null>(null);

  async function handleSocial(provider: SocialProvider) {
    if (loading || socialLoading) return;
    setError("");
    setSocialLoading(provider);
    const result = await authClient.signIn.social({
      provider,
      callbackURL: "/app/swipe",
      newUserCallbackURL: "/onboarding",
      errorCallbackURL: "/login",
      requestSignUp: false,
    });
    if (result?.error) {
      setSocialLoading(null);
      const message = result.error.message || "";
      setError(/sign.?up|account/i.test(message)
        ? `No TUNU account is linked to that ${provider === "google" ? "Google" : "Apple"} account yet. Create an account first.`
        : message || `${provider === "google" ? "Google" : "Apple"} sign-in is not available right now.`);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    setLoading(true);
    const result = await authClient.signIn.email({ email, password });
    setLoading(false);

    if (result.error) {
      const status = Number(result.error.status || 0);
      const message = result.error.message || "";
      if (/verif/i.test(message)) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1`);
        return;
      }
      setError(status === 429 ? "Too many login attempts. Wait a moment and try again." : message || "Email or password is incorrect.");
      return;
    }

    router.push("/app/swipe");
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
          <p className={styles.eyebrow}>WELCOME BACK</p>
          <h1>Good to see you again.</h1>
          <p className={styles.intro}>Log in and pick up where you left off.</p>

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
              Email
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              <span className={styles.labelRow}>Password <Link href="/forgot-password">Forgot password?</Link></span>
              <PasswordInput
                name="password"
                autoComplete="current-password"
                wrapperClassName={styles.passwordWrap}
                buttonClassName={styles.visibilityButton}
              />
            </label>
            {error ? <p className={styles.error}>{error}</p> : null}
            <button type="submit" disabled={busy}>{loading ? "Logging in…" : "Log in"}</button>
          </form>

          <p className={styles.switch}>New to TUNU? <Link href="/signup">Create an account</Link></p>
        </section>
      </div>
    </main>
  );
}
