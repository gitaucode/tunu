"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "../auth.module.css";

export default function RestrictedSignOutButton() {
  const [loading, setLoading] = useState(false);

  async function signOut() {
    if (loading) return;
    setLoading(true);
    await authClient.signOut();
    window.location.assign("/");
  }

  return <button type="button" className={styles.primaryButton} onClick={signOut} disabled={loading}>{loading ? "Signing out…" : "Sign out"}</button>;
}
