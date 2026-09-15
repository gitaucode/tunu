"use client";

import { Info, X } from "lucide-react";
import { useState } from "react";
import styles from "./seeded-profile-info.module.css";

export default function SeededProfileInfo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={styles.infoButton}
        onClick={() => setOpen(true)}
        aria-label="About this beta test profile"
        title="About this profile"
      >
        <Info size={18} strokeWidth={2.1} aria-hidden="true" />
      </button>

      {open ? (
        <div className={styles.backdrop} role="presentation" onMouseDown={() => setOpen(false)}>
          <section
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-labelledby="seeded-profile-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close">
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <span className={styles.icon}><Info size={22} strokeWidth={2} aria-hidden="true" /></span>
            <small>BETA</small>
            <h2 id="seeded-profile-title">Beta test profile</h2>
            <p>
              This profile is part of TUNU&apos;s beta testing experience. It helps you explore profiles and discovery while our community is still growing.
            </p>
            <p className={styles.note}>Test profiles can&apos;t receive real matches or messages.</p>
            <button type="button" className={styles.gotIt} onClick={() => setOpen(false)}>Got it</button>
          </section>
        </div>
      ) : null}
    </>
  );
}
