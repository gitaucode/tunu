"use client";

import { useEffect, useState } from "react";
import { UsersRound } from "lucide-react";
import SwipeDeck, { type SwipeCardData } from "./swipe-deck";
import ReplayPassedButton from "./replay-passed-button";
import styles from "../discover/discover.module.css";
import polish from "../discover/discover-card-polish.module.css";

type Props = {
  cards: SwipeCardData[];
  viewerPhotoId?: string | null;
  discoveryLabel?: string | null;
  hasMoreCandidates: boolean;
  replayEnabled: boolean;
  plusActive: boolean;
};

export default function SwipeExperience({ cards, viewerPhotoId, discoveryLabel, hasMoreCandidates, replayEnabled, plusActive }: Props) {
  const [exhausted, setExhausted] = useState(cards.length === 0);
  const firstCardId = cards[0]?.profile.user_id || null;

  useEffect(() => {
    setExhausted(cards.length === 0);
  }, [cards.length, firstCardId]);

  if (exhausted || !cards.length) {
    return (
      <section className={styles.emptyState}>
        <div className={styles.emptyMark}>
          <UsersRound size={32} strokeWidth={1.7} aria-hidden="true" />
        </div>
        <h2>{discoveryLabel ? `No ${discoveryLabel.toLowerCase()} profiles right now.` : "You're all caught up for now."}</h2>
        <p>{discoveryLabel ? "Try another Discover category or check back later." : "You’ve seen everyone in your current filters. Want another look?"}</p>
        {!discoveryLabel && replayEnabled ? <ReplayPassedButton plusActive={plusActive} /> : null}
      </section>
    );
  }

  return (
    <div className={`${styles.layout} ${polish.layout} ${polish.stackViewport}`}>
      <SwipeDeck
        cards={cards}
        viewerPhotoId={viewerPhotoId || null}
        hasMoreCandidates={hasMoreCandidates}
        onExhausted={() => setExhausted(true)}
        plusActive={plusActive}
      />
    </div>
  );
}
