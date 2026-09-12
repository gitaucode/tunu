"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { ArrowLeftIcon } from "@/components/directional-icons";
import styles from "../auth.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      if (status === 403 || /verif/i.test(message)) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1`);
        return;
      }
      setError(status === 429 ? "Too many login attempts. Wait a moment and try again." : message || "Email or password is incorrect.");
      return;
    }

    router.push("/app/discover");
    router.refresh();
  }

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
            <button type="submit" disabled={loading}>{loading ? "Logging in…" : "Log in"}</button>
          </form>

          <p className={styles.switch}>New to TUNU? <Link href="/signup">Create an account</Link></p>
        </section>
      </div>
    </main>
  );
}
