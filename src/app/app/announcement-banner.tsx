"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import styles from "./shell.module.css";

export default function AnnouncementBanner({
  title,
  message,
  dismissible,
}: {
  title: string;
  message: string;
  dismissible: boolean;
}) {
  const storageKey = useMemo(() => `tunu:announcement:${title}\n${message}`, [message, title]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!dismissible) {
      setDismissed(false);
      return;
    }
    try {
      setDismissed(window.localStorage.getItem(storageKey) === "dismissed");
    } catch {
      setDismissed(false);
    }
  }, [dismissible, storageKey]);

  if (dismissed) return null;

  function dismiss() {
    if (!dismissible) return;
    try {
      window.localStorage.setItem(storageKey, "dismissed");
    } catch {}
    setDismissed(true);
  }

  return (
    <aside className={styles.announcement} role="status">
      <div>
        <strong>{title}</strong>
        <span>{message}</span>
      </div>
      {dismissible ? (
        <button type="button" onClick={dismiss} aria-label="Dismiss announcement">
          <X size={16} strokeWidth={1.9} />
        </button>
      ) : null}
    </aside>
  );
}
