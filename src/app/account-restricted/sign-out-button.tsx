"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "../auth.module.css";

export default function RestrictedSignOutButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("We couldn’t sign you out. Check your connection and try again.");
        return;
      }
    } catch {
      setError("We couldn’t sign you out. Check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }
    window.location.replace("/login");
  }

  return (
    <>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button type="button" className={styles.primaryButton} onClick={signOut} disabled={loading}>{loading ? "Signing out…" : "Sign out"}</button>
    </>
  );
}
