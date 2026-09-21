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
import PlusUpgradeNudge from "../plus-upgrade-nudge";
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
  plusActive?: boolean;
  variant?: "default" | "swipe" | "meet";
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

function commitSwipe(targetUserId: string) {
  window.dispatchEvent(new CustomEvent("tunu:swipe-committed", { detail: { targetUserId } }));
}

export default function DiscoverActions({ targetUserId, displayName, allowIntroductions, isSeeded = false, viewerPhotoId, targetPhotoId, plusActive = false, variant = "default" }: Props) {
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
  const [upgradeNudgeOpen, setUpgradeNudgeOpen] = useState(false);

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

  const continueAfterMatch = useCallback(() => {
    setMatched(false);
    commitSwipe(targetUserId);
  }, [targetUserId]);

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
      alreadyInterested?: boolean;
    };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "That action could not be completed.");
      window.dispatchEvent(new CustomEvent("tunu:swipe-reset", { detail: { targetUserId } }));
      return;
    }

    const remainingDelay = animationDelay > 0
      ? Math.max(0, animationDelay - (performance.now() - startedAt))
      : 0;

    if (data.seeded) {
      clearRewind();
      if (variant === "meet" && action === "interest") {
        window.dispatchEvent(new CustomEvent("tunu:meet-feedback", {
          detail: { message: `Interest noted for ${displayName}.` },
        }));
      }
      if (remainingDelay > 0) window.setTimeout(() => commitSwipe(targetUserId), remainingDelay);
      else commitSwipe(targetUserId);
      return;
    }

    if (data.matched) {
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

    if (variant === "meet" && action !== "pass") {
      const message = action === "intro"
        ? `Introduction sent to ${displayName}.`
        : data.alreadyInterested
          ? `You already showed interest in ${displayName}.`
          : `Interested sent to ${displayName}.`;
      window.dispatchEvent(new CustomEvent("tunu:meet-feedback", { detail: { message } }));
    }

    if (remainingDelay > 0) window.setTimeout(() => commitSwipe(targetUserId), remainingDelay);
    else commitSwipe(targetUserId);
  }, [clearRewind, displayName, loading, rememberSwipe, targetUserId, variant]);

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
      setNotice("Messaging isn’t available for beta test profiles. You’ll be able to message real members when you match.");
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
    variant === "swipe" ? styles.swipeActions : "",
    variant === "meet" ? styles.meetActions : "",
    swipePreview ? styles.gestureActive : "",
    swipePreview === "pass" ? styles.gesturePass : "",
    swipePreview === "interest" ? styles.gestureInterest : "",
  ].filter(Boolean).join(" ");

  const messageUnavailable = isSeeded || !allowIntroductions;

  return (
    <div className={`${styles.area} ${variant === "swipe" ? styles.swipeArea : ""} ${variant === "meet" ? styles.meetArea : ""}`}>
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
          <p>Pick a conversation starter. Sending it also shows {displayName} you&apos;re interested.</p>
          <div className={styles.introChoices}>
            {INTRODUCTION_TEMPLATE_KEYS.map((key) => (
              <button
                type="button"
                key={key}
                className={introChoice === key ? styles.choiceActive : styles.choice}
                onClick={() => setIntroChoice(key)}
                disabled={Boolean(loading)}
              >
                “{INTRODUCTION_TEMPLATES[key]}”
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
          onClick={() => plusActive ? void rewind() : setUpgradeNudgeOpen(true)}
          disabled={plusActive ? !rewindEntry || Boolean(loading) : Boolean(loading)}
          title={plusActive ? (rewindEntry ? "Rewind last swipe" : "Nothing to rewind yet") : "Rewind last swipe"}
        >
          <RotateCcw {...iconProps} />
          <span>{loading === "rewind" ? "Rewinding…" : "Rewind"}</span>
        </button>

        <button aria-label="Pass" className={`${styles.primaryAction} ${styles.pass}`} onClick={() => triggerSwipe("pass")} disabled={Boolean(loading)}>
          <X {...iconProps} />
          <span>{loading === "pass" ? "Passing…" : "Pass"}</span>
        </button>

        <button aria-label={`Interested in ${displayName}`} className={`${styles.primaryAction} ${styles.interested}`} onClick={() => triggerSwipe("interest")} disabled={Boolean(loading)}>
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

      <PlusUpgradeNudge
        open={upgradeNudgeOpen}
        onClose={() => setUpgradeNudgeOpen(false)}
        title="Made a mistake? Rewind it."
        description="Undo your last swipe with TUNU+."
      />
    </div>
  );
}
