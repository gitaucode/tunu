"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, RotateCcw, Send, X } from "lucide-react";
import {
  INTRODUCTION_TEMPLATES,
  INTRODUCTION_TEMPLATE_KEYS,
  type IntroductionTemplateKey,
} from "@/lib/introductions";
import MatchCelebration from "../match-celebration";
import styles from "./discover-actions.module.css";

const iconProps = { strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };
const REWIND_STORAGE_KEY = "tunu:last-swipe";
const REWIND_MAX_AGE_MS = 30 * 60 * 1000;

type Props = {
  targetUserId: string;
  displayName: string;
  allowIntroductions: boolean;
  isSeeded?: boolean;
  viewerPhotoId?: string | null;
  targetPhotoId?: string | null;
  /**
   * Set true when this component is rendered inside a SwipeDeck front card.
   * In deck mode, successful like/pass/intro actions fire `tunu:swipe-committed`
   * so the deck's client-side queue handles card removal without a full RSC
   * refresh on every swipe. router.refresh() is only called when the deck buffer
   * needs replenishing (handled by SwipeDeck), on rewind, or after a match is
   * confirmed by the user.
   */
  deckMode?: boolean;
};

type SwipeAction = "interest" | "pass";

type SwipeRequest = {
  targetUserId: string;
  action: SwipeAction;
  duration?: number;
};

type SwipePreview = {
  targetUserId: string;
  action: SwipeAction | null;
};

/** Fired by DiscoverActions after a successful non-match swipe in deck mode. */
type SwipeCommitted = {
  targetUserId: string;
  /** Remaining ms of the exit animation. SwipeDeck waits this long before popping the card. */
  duration: number;
};

type RewindEntry = {
  targetUserId: string;
  action: SwipeAction;
  createdAt: number;
};

function readRewindEntry(): RewindEntry | null {
  try {
    const raw = window.sessionStorage.getItem(REWIND_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RewindEntry>;
    if (!parsed.targetUserId || (parsed.action !== "interest" && parsed.action !== "pass") || typeof parsed.createdAt !== "number") {
      window.sessionStorage.removeItem(REWIND_STORAGE_KEY);
      return null;
    }
    if (Date.now() - parsed.createdAt > REWIND_MAX_AGE_MS) {
      window.sessionStorage.removeItem(REWIND_STORAGE_KEY);
      return null;
    }
    return parsed as RewindEntry;
  } catch {
    window.sessionStorage.removeItem(REWIND_STORAGE_KEY);
    return null;
  }
}

function writeRewindEntry(entry: RewindEntry | null) {
  try {
    if (entry) window.sessionStorage.setItem(REWIND_STORAGE_KEY, JSON.stringify(entry));
    else window.sessionStorage.removeItem(REWIND_STORAGE_KEY);
  } catch {}
}

export default function DiscoverActions({ targetUserId, displayName, allowIntroductions, isSeeded = false, viewerPhotoId, targetPhotoId, deckMode = false }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"interest" | "pass" | "intro" | "rewind" | null>(null);
  const [matched, setMatched] = useState(false);
  const [conversationId, setConversationId] = useState<string>();
  const [introOpen, setIntroOpen] = useState(false);
  const [introChoice, setIntroChoice] = useState<IntroductionTemplateKey>("noticed_you");
  const [rewindEntry, setRewindEntry] = useState<RewindEntry | null>(null);
  const [swipePreview, setSwipePreview] = useState<SwipeAction | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const entry = readRewindEntry();
    setRewindEntry(entry?.targetUserId === targetUserId ? null : entry);
  }, [targetUserId]);

  const rememberSwipe = useCallback((action: SwipeAction) => {
    const entry: RewindEntry = { targetUserId, action, createdAt: Date.now() };
    writeRewindEntry(entry);
    setRewindEntry(entry);
  }, [targetUserId]);

  const clearRewind = useCallback(() => {
    writeRewindEntry(null);
    setRewindEntry(null);
  }, []);

  /**
   * Called after the user dismisses the match celebration. Always does a full
   * RSC refresh so the deck replenishes and the matched user is excluded.
   */
  const continueAfterMatch = useCallback(() => {
    setMatched(false);
    router.refresh();
  }, [router]);

  const act = useCallback(async (action: "interest" | "pass" | "intro", templateKey?: IntroductionTemplateKey, animationDelay = 0) => {
    if (loading) return;
    setLoading(action);
    setError("");
    setNotice("");
    const startedAt = performance.now();
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action, templateKey }),
    });
    const data = await response.json().catch(() => ({})) as {
      error?: string;
      matched?: boolean;
      conversationId?: string;
      seeded?: boolean;
    };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "That action could not be completed.");
      // Let swipeable-card snap back if a gesture was in progress.
      window.dispatchEvent(new CustomEvent("tunu:swipe-reset", { detail: { targetUserId } }));
      return;
    }

    // How long to wait before committing the card removal — accounts for the
    // portion of the exit animation that hasn't elapsed yet while the API was
    // in flight.
    const remainingDelay = animationDelay > 0
      ? Math.max(0, animationDelay - (performance.now() - startedAt))
      : 0;

    if (data.seeded) {
      // Seeded profiles never enter the real social graph. No rewind entry.
      clearRewind();
      if (deckMode) {
        // In deck mode let SwipeDeck remove the card; it will refresh when
        // the buffer runs low. No immediate router.refresh() needed.
        window.dispatchEvent(new CustomEvent<SwipeCommitted>("tunu:swipe-committed", {
          detail: { targetUserId, duration: remainingDelay },
        }));
      } else if (remainingDelay > 0) {
        window.setTimeout(() => router.refresh(), remainingDelay);
      } else {
        router.refresh();
      }
      return;
    }

    if (data.matched) {
      // Keep the card mounted so the match celebration overlay remains visible.
      // After the user taps "Continue", continueAfterMatch() does a full refresh
      // which resets the deck without the matched user.
      clearRewind();
      const showMatch = () => {
        setConversationId(data.conversationId);
        setMatched(true);
        setIntroOpen(false);
      };
      if (remainingDelay > 0) window.setTimeout(showMatch, remainingDelay);
      else showMatch();
      return;
    }

    if (action === "interest" || action === "pass") rememberSwipe(action);
    else clearRewind();

    if (deckMode) {
      // Signal SwipeDeck to pop this card from the client-side queue. The deck
      // will call router.refresh() once the buffer drops to REFILL_THRESHOLD,
      // so we avoid a server round-trip on every single swipe.
      window.dispatchEvent(new CustomEvent<SwipeCommitted>("tunu:swipe-committed", {
        detail: { targetUserId, duration: remainingDelay },
      }));
    } else if (remainingDelay > 0) {
      window.setTimeout(() => router.refresh(), remainingDelay);
    } else {
      router.refresh();
    }
  }, [clearRewind, deckMode, loading, rememberSwipe, router, targetUserId]);

  const rewind = useCallback(async () => {
    const entry = rewindEntry || readRewindEntry();
    if (!entry || loading) return;

    setLoading("rewind");
    setError("");
    setNotice("");
    const response = await fetch("/api/discovery/rewind", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: entry.targetUserId, action: entry.action }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setLoading(null);

    if (!response.ok) {
      clearRewind();
      setError(data.error || "That swipe can no longer be rewound.");
      return;
    }

    clearRewind();
    // Rewind always needs a full RSC refresh to restore the rewound profile
    // to the front of the deck on the server side.
    router.refresh();
  }, [clearRewind, loading, rewindEntry, router]);

  useEffect(() => {
    function handleSwipe(event: Event) {
      const detail = (event as CustomEvent<SwipeRequest>).detail;
      if (!detail || detail.targetUserId !== targetUserId) return;
      void act(detail.action, undefined, Math.max(180, detail.duration || 300));
    }
    function handlePreview(event: Event) {
      const detail = (event as CustomEvent<SwipePreview>).detail;
      if (!detail || detail.targetUserId !== targetUserId) return;
      setSwipePreview(detail.action);
      if (detail.action) {
        setNotice("");
        setError("");
      }
    }
    window.addEventListener("tunu:swipe-action", handleSwipe);
    window.addEventListener("tunu:swipe-preview", handlePreview);
    return () => {
      window.removeEventListener("tunu:swipe-action", handleSwipe);
      window.removeEventListener("tunu:swipe-preview", handlePreview);
    };
  }, [act, targetUserId]);

  function triggerSwipe(action: SwipeAction) {
    if (loading) return;
    const detail: SwipeRequest = { targetUserId, action, duration: 200 };
    window.dispatchEvent(new CustomEvent<SwipeRequest>("tunu:swipe-action", { detail }));
  }

  function openMessage() {
    setError("");
    if (isSeeded) {
      setNotice("Messaging isn't available for beta test profiles. You'll be able to message real members when you match.");
      return;
    }
    if (!allowIntroductions) {
      setNotice(`${displayName} accepts messages after matching.`);
      return;
    }
    setNotice("");
    setIntroOpen(true);
  }

  const actionsClassName = [
    styles.actions,
    swipePreview ? styles.gestureActive : "",
    swipePreview === "pass" ? styles.gesturePass : "",
    swipePreview === "interest" ? styles.gestureInterest : "",
  ].filter(Boolean).join(" ");

  const messageUnavailable = isSeeded || !allowIntroductions;

  return (
    <div className={styles.area}>
      {matched ? (
        <MatchCelebration
          displayName={displayName}
          conversationId={conversationId}
          viewerPhotoId={viewerPhotoId}
          otherPhotoId={targetPhotoId}
          onContinue={continueAfterMatch}
        />
      ) : null}

      {introOpen ? (
        <section className={styles.introPanel} aria-label={`Send ${displayName} an introduction`}>
          <div className={styles.introHeader}>
            <div>
              <span>MESSAGE</span>
              <h3>Say hello without the awkward part.</h3>
            </div>
            <button type="button" onClick={() => setIntroOpen(false)} aria-label="Close message choices"><X size={18} {...iconProps} /></button>
          </div>
          <p>Pick one TUNU-written message. Sending it also shows {displayName} you&apos;re interested.</p>
          <div className={styles.introChoices}>
            {INTRODUCTION_TEMPLATE_KEYS.map((key) => (
              <button
                type="button"
                key={key}
                className={introChoice === key ? styles.choiceActive : styles.choice}
                onClick={() => setIntroChoice(key)}
                disabled={Boolean(loading)}
              >
                &ldquo;{INTRODUCTION_TEMPLATES[key]}&rdquo;
              </button>
            ))}
          </div>
          <div className={styles.introFooter}>
            <button type="button" className={styles.introCancel} onClick={() => setIntroOpen(false)} disabled={Boolean(loading)}>Cancel</button>
            <button type="button" className={styles.introSend} onClick={() => act("intro", introChoice)} disabled={Boolean(loading)}>
              <Send size={17} {...iconProps} />
              {loading === "intro" ? "Sending…" : "Send message"}
            </button>
          </div>
        </section>
      ) : null}

      <div className={actionsClassName}>
        <button
          type="button"
          aria-label="Rewind last swipe"
          className={`${styles.secondaryAction} ${styles.rewind}`}
          onClick={() => void rewind()}
          disabled={!rewindEntry || Boolean(loading)}
          title={rewindEntry ? "Rewind last swipe" : "Nothing to rewind yet"}
        >
          <RotateCcw {...iconProps} />
          <span>{loading === "rewind" ? "Rewinding…" : "Rewind"}</span>
        </button>

        <button aria-label="Pass" className={`${styles.primaryAction} ${styles.pass}`} onClick={() => triggerSwipe("pass")} disabled={Boolean(loading)}>
          <X {...iconProps} />
          <span>{loading === "pass" ? "Passing…" : "Pass"}</span>
        </button>

        <button aria-label={`Interested in ${displayName}`} className={`${styles.primaryAction} ${styles.interested}`} onClick={() => isSeeded ? triggerSwipe("interest") : act("interest")} disabled={Boolean(loading)}>
          <Heart {...iconProps} />
          <span>{loading === "interest" ? "Sending…" : "Interested"}</span>
        </button>

        <button
          type="button"
          className={`${styles.secondaryAction} ${styles.messageTrigger} ${messageUnavailable ? styles.messageUnavailable : ""}`}
          onClick={openMessage}
          disabled={Boolean(loading)}
          aria-label={isSeeded ? "Messaging is unavailable for beta test profiles" : allowIntroductions ? `Message ${displayName}` : `${displayName} accepts messages after matching`}
          aria-disabled={messageUnavailable}
          title={isSeeded ? "Messaging unavailable for beta test profiles" : allowIntroductions ? `Message ${displayName}` : "Messages available after matching"}
        >
          <Send {...iconProps} />
          <span>Message</span>
        </button>
      </div>

      {!swipePreview && notice ? <p className={styles.notice}>{notice}</p> : null}
      {!swipePreview && error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}