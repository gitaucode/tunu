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

type SwipeRequest = {
  targetUserId: string;
  duration?: number;
};

type Props = {
  cards: CardData[];
  viewerPhotoId?: string | null;
};

// How many cards must be left in the queue before we kick off a server refresh
// to replenish. Set to 1 so the refresh happens in the background while the
// user is still looking at the last card.
const REFILL_THRESHOLD = 1;

export default function SwipeDeck({ cards: initialCards, viewerPhotoId }: Props) {
  const router = useRouter();
  // The local queue of cards. The server pre-fetches up to 8; we drain it
  // client-side so each swipe is instant with no round-trip.
  const [queue, setQueue] = useState<CardData[]>(initialCards);
  // Whether we've already fired a background refresh for this batch.
  const refreshPending = useRef(false);

  // Keep the queue in sync when the server re-renders with a fresh batch
  // (after router.refresh() completes).
  useEffect(() => {
    setQueue(initialCards);
    refreshPending.current = false;
  }, [initialCards]);

  const popCard = useCallback((targetUserId: string) => {
    setQueue((prev) => {
      const next = prev.filter((c) => c.profile.user_id !== targetUserId);
      // Trigger a background server refresh when the buffer runs low so the
      // next batch is ready before the user finishes the current deck.
      if (next.length <= REFILL_THRESHOLD && !refreshPending.current) {
        refreshPending.current = true;
        router.refresh();
      }
      return next;
    });
  }, [router]);

  useEffect(() => {
    function handleSwipe(event: Event) {
      const detail = (event as CustomEvent<SwipeRequest>).detail;
      if (!detail) return;
      const duration = Math.max(180, detail.duration || 300);
      // Wait for the exit animation to finish, then pop the card.
      setTimeout(() => popCard(detail.targetUserId), Math.max(160, duration - 20));
    }

    window.addEventListener("tunu:swipe-action", handleSwipe);
    return () => window.removeEventListener("tunu:swipe-action", handleSwipe);
  }, [popCard]);

  const current = queue[0] ?? null;
  const next = queue[1] ?? null;

  if (!current) return null;

  return (
    <div className={polish.stack}>
      {next ? (
        <div className={polish.backCard} aria-hidden="true">
          <ProfileCard profile={next.profile} photos={next.photos} viewerPhotoId={viewerPhotoId || null} showActions={false} />
        </div>
      ) : null}
      <div className={polish.frontCard}>
        <SwipeableCard key={current.profile.user_id} targetUserId={current.profile.user_id}>
          <ProfileCard profile={current.profile} photos={current.photos} viewerPhotoId={viewerPhotoId || null} priorityPhoto />
        </SwipeableCard>
      </div>
    </div>
  );
}
