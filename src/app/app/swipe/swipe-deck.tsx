"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SwipeableCard from "../discover/swipeable-card";
import ProfileCard from "../discover/profile-card";
import polish from "../discover/discover-card-polish.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type Profile = {
  user_id: string;
  display_name: string;
  age: number;
  locationText: string;
  distanceText: string | null;
  bio: string;
  dating_intention: string | null;
  interest_labels: string | null;
  sharedInterests: number;
  prompt_key: string | null;
  prompt_answer: string | null;
  allow_introductions: number;
  photo_id: string | null;
  is_seeded: number;
  is_verified: number;
};

type CardData = {
  profile: Profile;
  photos: Photo[];
};

/**
 * Fired by DiscoverActions (in deck mode) after the API confirms a successful
 * non-match like/pass/intro. SwipeDeck listens here instead of tunu:swipe-action
 * so the card is never removed before the server persists the action.
 */
type SwipeCommitted = {
  targetUserId: string;
  /** Remaining ms of the exit animation. SwipeDeck waits this long before popping. */
  duration: number;
};

type Props = {
  cards: CardData[];
  viewerPhotoId?: string | null;
};

// How many cards must be left in the queue before a background server refresh
// fires to replenish. Set to 1 so the refresh happens while the user is still
// viewing the last card — they never see a blank screen.
const REFILL_THRESHOLD = 1;

export default function SwipeDeck({ cards: initialCards, viewerPhotoId }: Props) {
  const router = useRouter();

  // Client-side card queue. The server pre-fetches up to DECK_SIZE (8) cards;
  // we drain it locally so each swipe is instant with no round-trip.
  const [queue, setQueue] = useState<CardData[]>(initialCards);

  // Guards against firing router.refresh() multiple times for the same batch.
  const refreshPending = useRef(false);

  // Pending commit timers — cleared on unmount to avoid acting on stale state.
  const commitTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Keep the queue in sync when the server delivers a fresh batch
  // (triggered by router.refresh() when the buffer runs low, or after a match).
  useEffect(() => {
    setQueue(initialCards);
    refreshPending.current = false;
  }, [initialCards]);

  // Clean up any outstanding timers when the component unmounts.
  useEffect(() => {
    return () => {
      commitTimers.current.forEach(clearTimeout);
    };
  }, []);

  const popCard = useCallback((targetUserId: string) => {
    setQueue((prev) => {
      const next = prev.filter((c) => c.profile.user_id !== targetUserId);
      // Trigger a background server refresh when the buffer runs low so the
      // next batch lands before the user finishes the current deck.
      if (next.length <= REFILL_THRESHOLD && !refreshPending.current) {
        refreshPending.current = true;
        router.refresh();
      }
      return next;
    });
  }, [router]);

  useEffect(() => {
    function handleCommitted(event: Event) {
      const detail = (event as CustomEvent<SwipeCommitted>).detail;
      if (!detail) return;

      const { targetUserId, duration } = detail;
      const delay = Math.max(0, duration ?? 0);

      if (delay > 0) {
        // Wait for the exit animation to complete before removing the card from
        // the queue so the departing card's DOM node is still present during
        // the transition (prevents a layout jump).
        const timer = setTimeout(() => popCard(targetUserId), delay);
        commitTimers.current.push(timer);
      } else {
        popCard(targetUserId);
      }
    }

    window.addEventListener("tunu:swipe-committed", handleCommitted);
    return () => window.removeEventListener("tunu:swipe-committed", handleCommitted);
  }, [popCard]);

  const current = queue[0] ?? null;
  const next = queue[1] ?? null;

  if (!current) return null;

  return (
    <div className={polish.stack}>
      {next ? (
        <div className={polish.backCard} aria-hidden="true">
          {/* Back card: no actions, no deckMode needed — pointer-events:none via CSS */}
          <ProfileCard profile={next.profile} photos={next.photos} viewerPhotoId={viewerPhotoId || null} showActions={false} />
        </div>
      ) : null}
      <div className={polish.frontCard}>
        <SwipeableCard key={current.profile.user_id} targetUserId={current.profile.user_id}>
          {/* deckMode={true} tells DiscoverActions to fire tunu:swipe-committed
              instead of router.refresh() on success, so the queue drains locally. */}
          <ProfileCard profile={current.profile} photos={current.photos} viewerPhotoId={viewerPhotoId || null} priorityPhoto deckMode />
        </SwipeableCard>
      </div>
    </div>
  );
}
