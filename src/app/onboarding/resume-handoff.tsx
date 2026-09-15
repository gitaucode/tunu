"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import styles from "./resume-handoff.module.css";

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

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.logo}>tunu<span>✳</span></div>
        <p className={styles.eyebrow}>WELCOME BACK</p>
        <h1>Pick up where you left off.</h1>
        <p className={styles.intro}>
          Continue setting up your TUNU profile{displayName ? <> as <strong>{displayName}</strong></> : null}.
        </p>
        <div className={styles.account}>
          <span>Signed in as</span>
          <strong>{email}</strong>
        </div>
        <button type="button" className={styles.primary} onClick={() => router.push(continueHref)}>
          <span>Continue setup</span>
          <Play size={17} strokeWidth={2} fill="currentColor" aria-hidden="true" />
        </button>
        <p className={styles.hint}>Use “Switch account” above if this isn’t you.</p>
      </section>
    </main>
  );
}
