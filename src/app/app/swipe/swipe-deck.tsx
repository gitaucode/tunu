"use client";

import { useEffect, useRef, useState } from "react";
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
  public_orientation: string | null;
  public_zodiac: string | null;
  interest_labels: string | null;
  sharedInterests: number;
  prompt_key: string | null;
  prompt_answer: string | null;
  allow_introductions: number;
  photo_id: string | null;
  is_seeded: number;
  is_verified: number;
  is_plus: number;
};

export type SwipeCardData = {
  profile: Profile;
  photos: Photo[];
};

type SwipeRequest = {
  targetUserId: string;
  duration?: number;
};

type Props = {
  cards: SwipeCardData[];
  viewerPhotoId?: string | null;
  hasMoreCandidates: boolean;
  onExhausted: () => void;
  plusActive: boolean;
};

export default function SwipeDeck({ cards, viewerPhotoId, hasMoreCandidates, onExhausted, plusActive }: Props) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [promoted, setPromoted] = useState(false);
  const promoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = cards[index] || null;
  const next = cards[index + 1] || null;

  useEffect(() => {
    setIndex(0);
    setPromoted(false);
  }, [cards[0]?.profile.user_id]);

  useEffect(() => {
    if (!current) return;

    function handleSwipe(event: Event) {
      const detail = (event as CustomEvent<SwipeRequest>).detail;
      if (!next || !detail || detail.targetUserId !== current.profile.user_id) return;

      if (promoteTimer.current) clearTimeout(promoteTimer.current);
      const duration = Math.max(180, detail.duration || 300);
      promoteTimer.current = setTimeout(() => setPromoted(true), Math.max(160, duration - 20));
    }

    function handleReset(event: Event) {
      const detail = (event as CustomEvent<{ targetUserId?: string }>).detail;
      if (detail?.targetUserId !== current.profile.user_id) return;
      if (promoteTimer.current) clearTimeout(promoteTimer.current);
      setPromoted(false);
    }

    function handleCommitted(event: Event) {
      const detail = (event as CustomEvent<{ targetUserId?: string }>).detail;
      if (detail?.targetUserId !== current.profile.user_id) return;
      if (promoteTimer.current) clearTimeout(promoteTimer.current);

      if (next) {
        setIndex((value) => value + 1);
        setPromoted(false);
        return;
      }

      if (hasMoreCandidates) {
        router.refresh();
        return;
      }

      setPromoted(false);
      onExhausted();
    }

    window.addEventListener("tunu:swipe-action", handleSwipe);
    window.addEventListener("tunu:swipe-reset", handleReset);
    window.addEventListener("tunu:swipe-committed", handleCommitted);
    return () => {
      window.removeEventListener("tunu:swipe-action", handleSwipe);
      window.removeEventListener("tunu:swipe-reset", handleReset);
      window.removeEventListener("tunu:swipe-committed", handleCommitted);
      if (promoteTimer.current) clearTimeout(promoteTimer.current);
    };
  }, [current, hasMoreCandidates, next, onExhausted, router]);

  if (!current) return null;

  if (promoted && next) {
    return (
      <div className={polish.stack}>
        <div className={polish.frontCard}>
          <SwipeableCard key={next.profile.user_id} targetUserId={next.profile.user_id}>
            <ProfileCard profile={next.profile} photos={next.photos} viewerPhotoId={viewerPhotoId || null} priorityPhoto viewerPlusActive={plusActive} variant="swipe" />
          </SwipeableCard>
        </div>
      </div>
    );
  }

  return (
    <div className={polish.stack}>
      {next ? (
        <div className={polish.backCard} aria-hidden="true">
          <ProfileCard profile={next.profile} photos={next.photos} viewerPhotoId={viewerPhotoId || null} showActions={false} viewerPlusActive={plusActive} variant="swipe" />
        </div>
      ) : null}
      <div className={polish.frontCard}>
        <SwipeableCard key={current.profile.user_id} targetUserId={current.profile.user_id}>
          <ProfileCard profile={current.profile} photos={current.photos} viewerPhotoId={viewerPhotoId || null} priorityPhoto viewerPlusActive={plusActive} variant="swipe" />
        </SwipeableCard>
      </div>
    </div>
  );
}
