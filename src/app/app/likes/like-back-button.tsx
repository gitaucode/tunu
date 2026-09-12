"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, X } from "lucide-react";
import MatchCelebration from "../match-celebration";
import styles from "../social.module.css";

const iconProps = { size: 16, strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };

type Props = {
  userId: string;
  displayName: string;
  viewerPhotoId?: string | null;
  otherPhotoId?: string | null;
  afterPassHref?: string;
  matchContinueHref?: string;
  matchContinueLabel?: string;
};

export default function LikeBackButton({
  userId,
  displayName,
  viewerPhotoId,
  otherPhotoId,
  afterPassHref,
  matchContinueHref,
  matchContinueLabel = "Back to interests",
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"interest" | "pass" | null>(null);
  const [conversationId, setConversationId] = useState<string>();
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState("");

  const continueAfterMatch = useCallback(() => {
    setMatched(false);
    if (matchContinueHref) {
      router.push(matchContinueHref);
      return;
    }
    router.refresh();
  }, [matchContinueHref, router]);

  async function decide(action: "interest" | "pass") {
    if (loading) return;
    setLoading(action);
    setError("");
    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: userId, action }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean; conversationId?: string };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "Could not update this interest.");
      return;
    }

    if (data.matched) {
      setConversationId(data.conversationId);
      setMatched(true);
      return;
    }

    if (action === "pass" && afterPassHref) {
      router.push(afterPassHref);
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.decisionWrap}>
      {matched ? (
        <MatchCelebration
          displayName={displayName}
          conversationId={conversationId}
          viewerPhotoId={viewerPhotoId}
          otherPhotoId={otherPhotoId}
          onContinue={continueAfterMatch}
          continueLabel={matchContinueLabel}
        />
      ) : null}
      <button className={styles.secondary} type="button" onClick={() => decide("pass")} disabled={Boolean(loading)}><X {...iconProps} />{loading === "pass" ? "Passing…" : "Pass"}</button>
      <button className={styles.primary} type="button" onClick={() => decide("interest")} disabled={Boolean(loading)}><Heart {...iconProps} />{loading === "interest" ? "Matching…" : "Interested"}</button>
      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}
