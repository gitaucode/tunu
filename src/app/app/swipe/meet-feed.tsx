"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { UsersRound } from "lucide-react";
import ProfileCard from "../discover/profile-card";
import styles from "./meet-feed.module.css";

const GESTURE_HINT_KEY = "tunu-meet-gesture-hint-seen";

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

export type MeetCardData = {
  profile: Profile;
  photos: Photo[];
};

type Props = {
  cards: MeetCardData[];
  viewerPhotoId?: string | null;
  discoveryLabel?: string | null;
  plusActive: boolean;
};

export default function MeetFeed({ cards, viewerPhotoId, discoveryLabel, plusActive }: Props) {
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [showGestureHint, setShowGestureHint] = useState(false);
  const [feedback, setFeedback] = useState("");
  const feedbackTimer = useRef<number | null>(null);

  useEffect(() => {
    setRemoved(new Set());
  }, [cards[0]?.profile.user_id, cards.length]);

  useEffect(() => {
    if (sessionStorage.getItem(GESTURE_HINT_KEY)) return;

    setShowGestureHint(true);
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(GESTURE_HINT_KEY, "1");
      setShowGestureHint(false);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function handleFeedback(event: Event) {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (!message) return;
      setFeedback(message);
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = window.setTimeout(() => setFeedback(""), 3200);
    }

    window.addEventListener("tunu:meet-feedback", handleFeedback);
    return () => {
      window.removeEventListener("tunu:meet-feedback", handleFeedback);
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    };
  }, []);

  useEffect(() => {
    function handleCommitted(event: Event) {
      const targetUserId = (event as CustomEvent<{ targetUserId?: string }>).detail?.targetUserId;
      if (!targetUserId) return;
      setRemoved((current) => {
        const next = new Set(current);
        next.add(targetUserId);
        return next;
      });
    }

    window.addEventListener("tunu:swipe-committed", handleCommitted);
    return () => window.removeEventListener("tunu:swipe-committed", handleCommitted);
  }, []);

  function dismissGestureHint() {
    if (!showGestureHint) return;
    sessionStorage.setItem(GESTURE_HINT_KEY, "1");
    setShowGestureHint(false);
  }

  const visibleCards = useMemo(
    () => cards.filter((card) => !removed.has(card.profile.user_id)),
    [cards, removed],
  );
  const feedbackNotice = feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null;

  if (!visibleCards.length) {
    return (
      <>
        <section className={styles.empty}>
          <span><UsersRound size={30} strokeWidth={1.7} /></span>
          <h2>{discoveryLabel ? `No ${discoveryLabel.toLowerCase()} profiles right now.` : "You’re caught up for now."}</h2>
          <p>{discoveryLabel ? "Try another Discover category or come back later." : "New people will appear here as your community grows."}</p>
        </section>
        {feedbackNotice}
      </>
    );
  }

  return (
    <>
      <section
        className={styles.feed}
        aria-label={discoveryLabel ? `${discoveryLabel} profiles` : "Meet profiles"}
        onScroll={(event) => {
          if (event.currentTarget.scrollTop > 8) dismissGestureHint();
        }}
      >
        {visibleCards.map((card, index) => (
          <article className={styles.item} key={card.profile.user_id}>
            <ProfileCard
              profile={card.profile}
              photos={card.photos}
              viewerPhotoId={viewerPhotoId || null}
              priorityPhoto={index < 2}
              viewerPlusActive={plusActive}
              variant="meet"
            />
            {index === 0 && showGestureHint ? (
              <div className={styles.gestureHint} aria-hidden="true">
                <span>Scroll for next <b>·</b> Swipe left for profile</span>
              </div>
            ) : null}
          </article>
        ))}
      </section>
      {feedbackNotice}
    </>
  );
}
