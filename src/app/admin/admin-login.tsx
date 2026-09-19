"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./admin.module.css";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || googleLoading) return;

    setLoading(true);
    setError("");
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) {
        const message = result.error.message || "";
        if (/verif/i.test(message)) {
          setError("This TUNU account still needs email verification before it can sign in.");
        } else {
          setError("We could not sign in to this TUNU account. Check the email and password.");
        }
        return;
      }
      window.location.replace("https://admin.jointunu.com");
    } catch {
      setError("We could not connect to TUNU. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    if (loading || googleLoading) return;

    setGoogleLoading(true);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "https://admin.jointunu.com",
        errorCallbackURL: "https://admin.jointunu.com",
        requestSignUp: false,
      });
      if (!result?.error) return;
      setError("Google sign-in could not be completed for this TUNU account.");
    } catch {
      setError("We could not connect to Google. Check your connection and try again.");
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = loading || googleLoading;

  return (
    <main className={styles.adminLoginPage}>
      <section className={styles.adminLoginCard}>
        <div className={styles.adminLoginBrand}>
          <img src="/pwa/tunu-mark.svg?v=2" alt="" width={50} height={50} />
          <div>
            <span className={styles.eyebrow}>TUNU INTERNAL</span>
            <strong>Admin</strong>
          </div>
        </div>

        <h1>Sign in to TUNU Admin.</h1>
        <p>Cloudflare has already approved this browser. Now sign in with the TUNU account that has an admin or moderator role.</p>

        <button
          type="button"
          className={styles.googleButton}
          onClick={() => void handleGoogle()}
          disabled={busy}
        >
          {googleLoading ? "Connecting to Google…" : "Continue with Google"}
        </button>

        <div className={styles.adminDivider}><span>or use your TUNU email</span></div>

        <form className={styles.adminLoginForm} onSubmit={handleSubmit}>
          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          <label>
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
          </label>
          {error ? <div className={styles.adminLoginError} role="alert">{error}</div> : null}
          <button type="submit" className={styles.adminLoginSubmit} disabled={busy}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <small className={styles.adminLoginNote}>No sign-up is available here. Admin access must be granted separately.</small>
      </section>
    </main>
  );
}
