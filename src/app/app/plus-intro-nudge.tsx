"use client";

import Link from "next/link";
import { Crown, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./plus-intro-nudge.module.css";

const VISITS_KEY = "tunu-plus-swipe-visits"; // Keep the legacy key so existing visit history is preserved.
const DISMISSED_KEY = "tunu-plus-nudge-dismissed-at";
const DISMISS_DAYS = 14;

export default function PlusIntroNudge({ plusActive }: { plusActive: boolean }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (plusActive || pathname !== "/app/meet") {
      setVisible(false);
      return;
    }

    const dismissedAt = Number(localStorage.getItem(DISMISSED_KEY) || 0);
    const dismissWindow = DISMISS_DAYS * 24 * 60 * 60 * 1000;
    if (dismissedAt && Date.now() - dismissedAt < dismissWindow) {
      setVisible(false);
      return;
    }

    const visits = Number(localStorage.getItem(VISITS_KEY) || 0) + 1;
    localStorage.setItem(VISITS_KEY, String(visits));
    setVisible(visits >= 3);
  }, [pathname, plusActive]);

  if (!visible) return null;

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setVisible(false);
  }

  return (
    <aside className={styles.nudge} aria-label="TUNU Plus">
      <span className={styles.icon} aria-hidden="true"><Crown size={20} strokeWidth={1.9} /></span>
      <div className={styles.copy}>
        <span>TUNU+</span>
        <strong>Want a little more control?</strong>
        <p>See who likes you and unlock more discovery controls. During beta, one successful referral gives you both a month free.</p>
      </div>
      <Link href="/app/plus" prefetch className={styles.action}>Explore TUNU+</Link>
      <button type="button" className={styles.close} onClick={dismiss} aria-label="Dismiss TUNU Plus message"><X size={17} /></button>
    </aside>
  );
}
