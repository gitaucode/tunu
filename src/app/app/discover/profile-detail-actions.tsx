"use client";

import { useEffect, useState } from "react";
import { Heart, Star, X } from "lucide-react";
import MatchCelebration from "../match-celebration";
import styles from "./profile-detail-actions.module.css";

type Props = {
  targetUserId: string;
  displayName: string;
  isSeeded?: boolean;
  viewerPhotoId?: string | null;
  targetPhotoId?: string | null;
  onDismiss: () => void;
  mode?: "default" | "meet";
};

type DiscoveryAction = "interest" | "pass";

const iconProps = { strokeWidth: 1.9, absoluteStrokeWidth: true, "aria-hidden": true as const };
const REWIND_STORAGE_KEY = "tunu:last-swipe";

function writeRewind(targetUserId: string, action: DiscoveryAction) {
  try {
    window.sessionStorage.setItem(REWIND_STORAGE_KEY, JSON.stringify({
      targetUserId,
      action,
      createdAt: Date.now(),
    }));
  } catch {}
}

function clearRewind() {
  try { window.sessionStorage.removeItem(REWIND_STORAGE_KEY); } catch {}
}

function commitSwipe(targetUserId: string) {
  window.dispatchEvent(new CustomEvent("tunu:swipe-committed", { detail: { targetUserId } }));
}

export default function ProfileDetailActions({
  targetUserId,
  displayName,
  isSeeded = false,
  viewerPhotoId,
  targetPhotoId,
  onDismiss,
  mode = "default",
}: Props) {
  const [loading, setLoading] = useState<DiscoveryAction | "favorite" | null>(null);
  const [favorited, setFavorited] = useState(false);
  const [favoriteKnown, setFavoriteKnown] = useState(false);
  const [matched, setMatched] = useState(false);
  const [conversationId, setConversationId] = useState<string>();
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    void fetch(`/api/discovery/favorite?targetUserId=${encodeURIComponent(targetUserId)}`, {
      cache: "no-store",
    }).then(async (response) => {
      const data = await response.json().catch(() => ({})) as { favorited?: boolean };
      if (!cancelled && response.ok) setFavorited(Boolean(data.favorited));
    }).finally(() => {
      if (!cancelled) setFavoriteKnown(true);
    });

    return () => { cancelled = true; };
  }, [targetUserId]);

  function haptic(duration = 8) {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(duration);
  }

  async function act(action: DiscoveryAction) {
    if (loading) return;
    setLoading(action);
    setError("");

    const response = await fetch("/api/discovery/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, action }),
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
      return;
    }

    haptic(action === "interest" ? 12 : 8);

    if (data.seeded || data.matched) clearRewind();
    else writeRewind(targetUserId, action);

    if (data.matched) {
      setConversationId(data.conversationId);
      setMatched(true);
      return;
    }

    const duration = 240;
    window.dispatchEvent(new CustomEvent("tunu:swipe-action", {
      detail: { targetUserId, action, duration, source: "detail" },
    }));
    onDismiss();
    window.setTimeout(() => commitSwipe(targetUserId), duration - 10);
  }

  async function toggleFavorite() {
    if (loading) return;
    const next = !favorited;
    setLoading("favorite");
    setError("");

    const response = await fetch("/api/discovery/favorite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId, favorite: next }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; favorited?: boolean };
    setLoading(null);

    if (!response.ok) {
      setError(data.error || "Favourite could not be updated.");
      return;
    }

    setFavorited(Boolean(data.favorited));
    setFavoriteKnown(true);
    haptic(8);
  }

  function continueAfterMatch() {
    setMatched(false);
    onDismiss();
    commitSwipe(targetUserId);
  }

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

      <div className={styles.actions} aria-label={`Actions for ${displayName}`}>
        {mode === "default" ? (
          <button
            type="button"
            className={`${styles.action} ${styles.pass}`}
            onClick={() => void act("pass")}
            disabled={Boolean(loading)}
            aria-label={`Pass on ${displayName}`}
            title="Pass"
          >
            <X {...iconProps} />
          </button>
        ) : null}

        <button
          type="button"
          className={`${styles.action} ${styles.favorite} ${favorited ? styles.favoriteActive : ""}`}
          onClick={() => void toggleFavorite()}
          disabled={Boolean(loading) || !favoriteKnown}
          aria-label={favorited ? `Remove ${displayName} from favourites` : `Add ${displayName} to favourites`}
          aria-pressed={favorited}
          title={favorited ? "Remove from favourites" : "Favourite"}
        >
          <Star {...iconProps} fill={favorited ? "currentColor" : "none"} />
        </button>

        <button
          type="button"
          className={`${styles.action} ${styles.like}`}
          onClick={() => void act("interest")}
          disabled={Boolean(loading)}
          aria-label={`Like ${displayName}`}
          title="Like"
        >
          <Heart {...iconProps} />
        </button>
      </div>

      {error ? <p className={styles.error} role="status">{error}</p> : null}
      {isSeeded && favorited ? <span className={styles.seededNote}>Saved for this beta profile.</span> : null}
    </div>
  );
}
