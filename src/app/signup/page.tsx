"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { ArrowLeftIcon } from "@/components/directional-icons";
import styles from "../auth.module.css";

export default function SignUpPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    const eligible = form.get("eligible") === "on";

    if (!eligible) {
      setError("TUNU is currently for women aged 18 and over who date women.");
      return;
    }

    setLoading(true);
    const result = await authClient.signUp.email({
      name,
      email,
      password,
      callbackURL: "/onboarding",
    });

    if (result.error) {
      setLoading(false);
      setError(result.error.message || "We could not create your account.");
      return;
    }

    setLoading(false);

    // Better Auth omits the signup session token when email verification is
    // required. Use the signup result itself rather than getSession(), which
    // can reflect an older browser session from another account.
    if (result.data?.token) {
      router.push("/onboarding");
    } else {
      router.push(`/verify-email?email=${encodeURIComponent(email)}&sent=1`);
    }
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
          <p className={styles.eyebrow}>JOIN TUNU</p>
          <h1>Make room for someone new.</h1>
          <p className={styles.intro}>Start with your account. We&apos;ll build your dating profile together next.</p>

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
              <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
              <small>At least 8 characters.</small>
            </label>
            <label className={styles.check}>
              <input name="eligible" type="checkbox" required />
              <span>I confirm that I am a woman, I am at least 18 years old, and I am joining TUNU to date women.</span>
            </label>
            {error ? <p className={styles.error}>{error}</p> : null}
            <button type="submit" disabled={loading}>{loading ? "Creating account…" : "Create account"}</button>
          </form>

          <p className={styles.switch}>Already have an account? <Link href="/login">Log in</Link></p>
        </section>
      </div>
    </main>
  );
}
