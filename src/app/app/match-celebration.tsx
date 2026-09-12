"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { MessageCircle, Sparkles, X } from "lucide-react";
import styles from "./match-celebration.module.css";

type Props = {
  displayName: string;
  conversationId?: string;
  viewerPhotoId?: string | null;
  otherPhotoId?: string | null;
  onContinue: () => void;
  continueLabel?: string;
};

export default function MatchCelebration({
  displayName,
  conversationId,
  viewerPhotoId,
  otherPhotoId,
  onContinue,
  continueLabel = "Keep discovering",
}: Props) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onContinue();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onContinue]);

  if (!mounted) return null;

  return createPortal(
    <div className={styles.backdrop}>
      <section className={styles.card} role="dialog" aria-modal="true" aria-labelledby="violet-match-title">
        <button type="button" className={styles.close} onClick={onContinue} aria-label="Close match celebration">
          <X size={18} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
        </button>

        <div className={styles.sparkOne}>✦</div>
        <div className={styles.sparkTwo}>✳</div>
        <div className={styles.photos} aria-hidden="true">
          <span className={styles.photoLeft}>
            {viewerPhotoId ? <img src={`/api/photos/${viewerPhotoId}`} alt="" /> : <span>V</span>}
          </span>
          <span className={styles.heart}><Sparkles size={23} strokeWidth={1.8} absoluteStrokeWidth /></span>
          <span className={styles.photoRight}>
            {otherPhotoId ? <img src={`/api/photos/${otherPhotoId}`} alt="" /> : <span>{displayName.charAt(0).toUpperCase()}</span>}
          </span>
        </div>

        <span className={styles.kicker}>IT&apos;S MUTUAL</span>
        <h2 id="violet-match-title">You and {displayName}<br />found a spark.</h2>
        <p>You both showed interest. The conversation is yours whenever you&apos;re ready.</p>

        <div className={styles.actions}>
          <button type="button" className={styles.message} onClick={() => router.push(conversationId ? `/app/messages?conversation=${conversationId}` : "/app/messages")}>
            <MessageCircle size={18} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
            Send a message
          </button>
          <button type="button" className={styles.continue} onClick={onContinue}>{continueLabel}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
