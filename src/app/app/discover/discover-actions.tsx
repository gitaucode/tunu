"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart, MessageCircle, Sparkles, X } from "lucide-react";
import {
  INTRODUCTION_TEMPLATES,
  INTRODUCTION_TEMPLATE_KEYS,
  type IntroductionTemplateKey,
} from "@/lib/introductions";
import styles from "./discover.module.css";

const iconProps = { strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };

type Props = {
  targetUserId: string;
  displayName: string;
  allowIntroductions: boolean;
};

export default function DiscoverActions({ targetUserId, displayName, allowIntroductions }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"interest" | "pass" | "intro" | null>(null);
  const [matched, setMatched] = useState(false);
  const [conversationId, setConversationId] = useState<string>();
  const [introOpen, setIntroOpen] = useState(false);
  const [introChoice, setIntroChoice] = useState<IntroductionTemplateKey>("noticed_you");
  const [error, setError] = useState("");

  async function act(action: "interest" | "pass" | "intro", templateKey?: IntroductionTemplateKey) {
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
      return;
    }

    if (data.matched) {
      setConversationId(data.conversationId);
      setMatched(true);
      setIntroOpen(false);
      return;
    }

    router.refresh();
  }

  if (matched) {
    return (
      <div className={styles.matchNotice}>
        <span className={styles.matchIcon}><Sparkles size={28} {...iconProps} /></span>
        <div><strong>It&apos;s mutual.</strong><p>You and {displayName} are interested in each other. You can start a conversation now.</p></div>
        <button onClick={() => router.push(conversationId ? `/app/messages?conversation=${conversationId}` : "/app/messages")}>Message {displayName}</button>
      </div>
    );
  }

  return (
    <div className={styles.actionArea}>
      {introOpen ? (
        <section className={styles.introPanel} aria-label={`Send ${displayName} an introduction`}>
          <div className={styles.introHeader}>
            <div>
              <span>INTRODUCTION</span>
              <h3>Say hello without the awkward part.</h3>
            </div>
            <button type="button" onClick={() => setIntroOpen(false)} aria-label="Close introduction choices"><X size={18} {...iconProps} /></button>
          </div>
          <p>Pick one Violet-written message. Sending it also shows {displayName} you&apos;re interested.</p>
          <div className={styles.introChoices}>
            {INTRODUCTION_TEMPLATE_KEYS.map((key) => (
              <button
                type="button"
                key={key}
                className={introChoice === key ? styles.introChoiceActive : styles.introChoice}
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
          <X size={19} {...iconProps} />
          {loading === "pass" ? "Passing…" : "Pass"}
        </button>
        <button aria-label={`Interested in ${displayName}`} className={styles.like} onClick={() => act("interest")} disabled={Boolean(loading)}>
          <Heart size={20} {...iconProps} />
          {loading === "interest" ? "Sending…" : "Interested"}
        </button>
      </div>

      {allowIntroductions && !introOpen ? (
        <button type="button" className={styles.introTrigger} onClick={() => setIntroOpen(true)} disabled={Boolean(loading)}>
          <MessageCircle size={16} {...iconProps} />
          Send an intro
        </button>
      ) : null}

      {error ? <p className={styles.actionError}>{error}</p> : null}
    </div>
  );
}
