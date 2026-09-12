"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, Sparkles, X } from "lucide-react";
import {
  INTRODUCTION_TEMPLATES,
  INTRODUCTION_TEMPLATE_KEYS,
  type IntroductionTemplateKey,
} from "@/lib/introductions";
import MatchCelebration from "../match-celebration";
import styles from "./discover-actions.module.css";

const iconProps = { strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };

type Props = {
  targetUserId: string;
  displayName: string;
  allowIntroductions: boolean;
  viewerPhotoId?: string | null;
  targetPhotoId?: string | null;
};

type SwipeRequest = {
  targetUserId: string;
  action: "interest" | "pass";
  duration?: number;
};

export default function DiscoverActions({ targetUserId, displayName, allowIntroductions, viewerPhotoId, targetPhotoId }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"interest" | "pass" | "intro" | null>(null);
  const [matched, setMatched] = useState(false);
  const [conversationId, setConversationId] = useState<string>();
  const [introOpen, setIntroOpen] = useState(false);
  const [introChoice, setIntroChoice] = useState<IntroductionTemplateKey>("noticed_you");
  const [error, setError] = useState("");

  const continueAfterMatch = useCallback(() => {
    setMatched(false);
    router.refresh();
  }, [router]);

  const act = useCallback(async (action: "interest" | "pass" | "intro", templateKey?: IntroductionTemplateKey, refreshDelay = 0) => {
    if (loading) return;
    setLoading(action);
    setError("");
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action, templateKey }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean; conversationId?: string };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "That action could not be completed.");
      window.dispatchEvent(new CustomEvent("tunu:swipe-reset", { detail: { targetUserId } }));
      return;
    }

    if (data.matched) {
      const showMatch = () => {
        setConversationId(data.conversationId);
        setMatched(true);
        setIntroOpen(false);
      };
      if (refreshDelay > 0) window.setTimeout(showMatch, refreshDelay);
      else showMatch();
      return;
    }

    if (refreshDelay > 0) window.setTimeout(() => router.refresh(), refreshDelay);
    else router.refresh();
  }, [loading, router, targetUserId]);

  useEffect(() => {
    function handleSwipe(event: Event) {
      const detail = (event as CustomEvent<SwipeRequest>).detail;
      if (!detail || detail.targetUserId !== targetUserId) return;
      void act(detail.action, undefined, Math.max(180, detail.duration || 300));
    }
    window.addEventListener("tunu:swipe-action", handleSwipe);
    return () => window.removeEventListener("tunu:swipe-action", handleSwipe);
  }, [act, targetUserId]);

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
              <span>INTRODUCTION</span>
              <h3>Say hello without the awkward part.</h3>
            </div>
            <button type="button" onClick={() => setIntroOpen(false)} aria-label="Close introduction choices"><X size={18} {...iconProps} /></button>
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
                “{INTRODUCTION_TEMPLATES[key]}”
              </button>
            ))}
          </div>
          <div className={styles.introFooter}>
            <button type="button" className={styles.introCancel} onClick={() => setIntroOpen(false)} disabled={Boolean(loading)}>Cancel</button>
            <button type="button" className={styles.introSend} onClick={() => act("intro", introChoice)} disabled={Boolean(loading)}>
              <MessageCircle size={17} {...iconProps} />
              {loading === "intro" ? "Sending…" : "Send intro"}
            </button>
          </div>
        </section>
      ) : null}

      <div className={styles.actions}>
        <button aria-label="Pass" className={styles.pass} onClick={() => act("pass")} disabled={Boolean(loading)}>
          <X size={24} {...iconProps} />
          <span>{loading === "pass" ? "Passing…" : "Pass"}</span>
        </button>
        {allowIntroductions ? (
          <button type="button" className={styles.introTrigger} onClick={() => setIntroOpen(true)} disabled={Boolean(loading)} aria-label={`Send ${displayName} an introduction`}>
            <Sparkles size={24} {...iconProps} />
            <span>Intro</span>
          </button>
        ) : null}
        <button aria-label={`Interested in ${displayName}`} className={styles.interested} onClick={() => act("interest")} disabled={Boolean(loading)}>
          <Heart size={24} {...iconProps} />
          <span>{loading === "interest" ? "Sending…" : "Interested"}</span>
        </button>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}
