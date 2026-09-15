"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import styles from "./onboarding.module.css";

export default function OnboardingAccountSwitch() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (searchParams.get("resume") === "1") return null;

  async function switchAccount() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("Couldn’t sign out. Try again.");
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("Couldn’t sign out. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.accountSwitchWrap}>
      <button type="button" className={styles.accountSwitch} onClick={switchAccount} disabled={loading}>
        <LogOut size={15} strokeWidth={1.9} aria-hidden="true" />
        <span>{loading ? "Signing out…" : "Switch account"}</span>
      </button>
      {error ? <span className={styles.accountSwitchError} role="alert">{error}</span> : null}
    </div>
  );
}
