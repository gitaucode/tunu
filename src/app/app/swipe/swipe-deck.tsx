"use client";

import { useEffect, useRef, useState } from "react";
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
  current: CardData;
  next: CardData | null;
  viewerPhotoId?: string | null;
};

export default function SwipeDeck({ current, next, viewerPhotoId }: Props) {
  const [promoted, setPromoted] = useState(false);
  const promoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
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

    window.addEventListener("tunu:swipe-action", handleSwipe);
    window.addEventListener("tunu:swipe-reset", handleReset);
    return () => {
      window.removeEventListener("tunu:swipe-action", handleSwipe);
      window.removeEventListener("tunu:swipe-reset", handleReset);
      if (promoteTimer.current) clearTimeout(promoteTimer.current);
    };
  }, [current.profile.user_id, next]);

  if (promoted && next) {
    return (
      <div className={polish.stack}>
        <div className={polish.frontCard}>
          <SwipeableCard key={next.profile.user_id} targetUserId={next.profile.user_id}>
            <ProfileCard profile={next.profile} photos={next.photos} viewerPhotoId={viewerPhotoId || null} priorityPhoto />
          </SwipeableCard>
        </div>
      </div>
    );
  }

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
