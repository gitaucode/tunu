"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import styles from "./settings.module.css";

export default function SignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    if (loading) return;
    setLoading(true);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return <button type="button" className={styles.signOut} onClick={signOut} disabled={loading}>{loading ? "Signing out…" : "Sign out"}</button>;
}
