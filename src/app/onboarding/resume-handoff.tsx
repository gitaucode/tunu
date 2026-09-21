"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronRight, RefreshCw } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import styles from "./resume-handoff.module.css";

type DraftSnapshot = {
  form?: { displayName?: unknown };
  step?: unknown;
};

const SECTIONS = [
  "Profile basics",
  "Photos",
  "Intentions & identity",
  "Interests & prompts",
  "Lifestyle & privacy",
] as const;

export default function ResumeHandoff({
  userId,
  fallbackName,
  email,
  continueHref,
  completedCount: initialCompletedCount,
}: {
  userId: string;
  fallbackName: string;
  email: string;
  continueHref: string;
  completedCount: number;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(fallbackName);
  const [completedCount, setCompletedCount] = useState(initialCompletedCount);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`tunu:onboarding-draft-v2:${userId}`);
      if (!raw) return;
      const draft = JSON.parse(raw) as DraftSnapshot;

      if (typeof draft.form?.displayName === "string" && draft.form.displayName.trim()) {
        setDisplayName(draft.form.displayName.trim());
      }
    } catch {
      setCompletedCount(initialCompletedCount);
    }
  }, [initialCompletedCount, userId]);

  const percent = completedCount * 20;
  const initial = useMemo(() => (displayName || email || "T").trim().charAt(0).toUpperCase(), [displayName, email]);

  async function switchAccount() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("We couldn’t switch accounts. Check your connection and try again.");
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("We couldn’t switch accounts. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  }

  function continueSetup() {
    router.push(continueHref);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.logo} aria-label="TUNU">
            <img src="/pwa/tunu-splash-logo-256.png?v=2" alt="TUNU" width={110} height={110} style={{ display: "block", width: 110, height: "auto" }} />
          </div>
          <button type="button" className={styles.switchTop} onClick={switchAccount} disabled={signingOut}>
            <RefreshCw size={18} strokeWidth={2.1} aria-hidden="true" />
            <span>{signingOut ? "Switching…" : "Switch account"}</span>
          </button>
        </header>

        <section className={styles.introBlock}>
          <p className={styles.eyebrow}>WELCOME BACK</p>
          <h1>Pick up where<br />you left off.</h1>
          <p className={styles.intro}>Continue setting up <strong>{displayName || "your TUNU profile"}.</strong></p>
        </section>

        <section className={styles.progressCard} aria-label="Profile setup progress">
          <div className={styles.accountRow}>
            <div className={styles.avatar} aria-hidden="true">{initial}</div>
            <div className={styles.identity}>
              <strong>{displayName || "TUNU member"}</strong>
              <span>{email}</span>
            </div>
          </div>

          <div className={styles.divider} />

          <div className={styles.progressHeading}>
            <strong>Profile setup</strong>
            <span>{completedCount} of {SECTIONS.length} completed</span>
          </div>

          <div className={styles.progressRow}>
            <div className={styles.progressTrack} aria-label={`${percent}% complete`}>
              <span style={{ width: `${percent}%` }} />
            </div>
            <strong className={styles.percent}>{percent}%</strong>
          </div>

          <div className={styles.sectionList}>
            {SECTIONS.map((label, index) => {
              const complete = index < completedCount;
              const current = index === completedCount;
              return (
                <div key={label} className={`${styles.sectionRow} ${current ? styles.sectionCurrent : ""}`}>
                  <span className={`${styles.sectionState} ${complete ? styles.sectionDone : ""}`}>
                    {complete ? <Check size={18} strokeWidth={2.5} aria-hidden="true" /> : null}
                  </span>
                  <span className={styles.sectionLabel}>{label}</span>
                  <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
              );
            })}
          </div>
        </section>

        <button type="button" className={styles.primary} onClick={continueSetup}>
          <span>Continue setup</span>
          <ArrowRight size={24} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <p className={styles.switchBottom}>
          Not {displayName || "this account"}?{" "}
          <button type="button" onClick={switchAccount} disabled={signingOut}>Switch account</button>
        </p>

        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </div>
    </main>
  );
}
