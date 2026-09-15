"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Play } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import styles from "./onboarding.module.css";

export default function ResumeHandoff({
  userId,
  fallbackName,
  email,
  continueHref,
}: {
  userId: string;
  fallbackName: string;
  email: string;
  continueHref: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(fallbackName);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`tunu:onboarding-draft:${userId}`);
      if (!raw) return;
      const draft = JSON.parse(raw) as { displayName?: unknown };
      if (typeof draft.displayName === "string" && draft.displayName.trim()) {
        setDisplayName(draft.displayName.trim());
      }
    } catch {}
  }, [userId]);

  async function switchAccount() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("We couldn’t sign you out. Check your connection and try again.");
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("We couldn’t sign you out. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className={styles.resumePage}>
      <section className={styles.resumeCard}>
        <div className={styles.resumeLogo}>tunu<span>✳</span></div>
        <p className={styles.resumeEyebrow}>WELCOME BACK</p>
        <h1>Pick up where you left off.</h1>
        <p className={styles.resumeIntro}>
          Continue setting up your TUNU profile{displayName ? <> as <strong>{displayName}</strong></> : null}.
        </p>
        <div className={styles.resumeAccount}>
          <span>Signed in as</span>
          <strong>{email}</strong>
        </div>
        <button type="button" className={styles.resumePrimary} onClick={() => router.push(continueHref)}>
          <span>Continue setup</span>
          <Play size={17} strokeWidth={2} fill="currentColor" aria-hidden="true" />
        </button>
        <button type="button" className={styles.resumeSecondary} onClick={switchAccount} disabled={signingOut}>
          <LogOut size={16} strokeWidth={1.9} aria-hidden="true" />
          <span>{signingOut ? "Signing out…" : "Switch account"}</span>
        </button>
        <p className={styles.resumeHint}>Switch account signs you out without deleting this profile setup.</p>
        {error ? <p className={styles.resumeError} role="alert">{error}</p> : null}
      </section>
    </main>
  );
}
