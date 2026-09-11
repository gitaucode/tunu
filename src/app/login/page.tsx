"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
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
      setError(result.error.message || "Email or password is incorrect.");
      return;
    }

    router.push("/app/discover");
    router.refresh();
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <Link href="/" className={styles.logo}>violet<span>✳</span></Link>
        <p className={styles.eyebrow}>WELCOME BACK</p>
        <h1>Pick up where you left off.</h1>
        <p className={styles.intro}>Log in to discover, match and talk to women on Violet.</p>

        <form onSubmit={handleSubmit} className={styles.form}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error ? <p className={styles.error}>{error}</p> : null}
          <button type="submit" disabled={loading}>{loading ? "Logging in…" : "Log in"}</button>
        </form>

        <p className={styles.switch}>New to Violet? <Link href="/signup">Create an account</Link></p>
      </section>
    </main>
  );
}
