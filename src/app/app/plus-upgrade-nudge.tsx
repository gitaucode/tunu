"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, X } from "lucide-react";
import styles from "./plus-upgrade-nudge.module.css";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  cta?: string;
  href?: string;
};

export default function PlusUpgradeNudge({
  open,
  onClose,
  title,
  description,
  cta = "Upgrade to TUNU+",
  href = "/app/plus",
}: Props) {
  if (!open) return null;

  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <section
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <span className={styles.icon} aria-hidden="true">
          <Sparkles size={22} strokeWidth={1.8} />
        </span>

        <div className={styles.copy}>
          <span className={styles.eyebrow}>TUNU+</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>

        <div className={styles.actions}>
          <Link href={href} className={styles.primary}>
            <span>{cta}</span>
            <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
          <button type="button" className={styles.secondary} onClick={onClose}>Not now</button>
        </div>
      </section>
    </div>
  );
}
