"use client";

import { useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/directional-icons";
import styles from "./discover.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type TapStart = {
  pointerId: number;
  x: number;
  y: number;
  time: number;
};

export default function DiscoverPhotoCarousel({ photos, displayName }: { photos: Photo[]; displayName: string }) {
  const [index, setIndex] = useState(0);
  const tapStart = useRef<TapStart | null>(null);
  const active = photos[index];
  if (!active) return null;

  function move(direction: -1 | 1) {
    setIndex((current) => (current + direction + photos.length) % photos.length);
  }

  return (
    <div
      className={styles.photoCarousel}
      aria-label={photos.length > 1 ? `Photo ${index + 1} of ${photos.length}. Tap the left or right side to change photos.` : `${displayName}'s profile photo`}
      onPointerDown={(event) => {
        if (photos.length <= 1) return;
        if (event.target instanceof Element && event.target.closest("button")) return;
        tapStart.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          time: performance.now(),
        };
      }}
      onPointerUp={(event) => {
        const start = tapStart.current;
        tapStart.current = null;
        if (!start || start.pointerId !== event.pointerId || photos.length <= 1) return;
        if (event.target instanceof Element && event.target.closest("button")) return;

        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const distance = Math.hypot(dx, dy);
        const elapsed = performance.now() - start.time;

        // Only a true tap changes photos. Horizontal/vertical movement remains
        // available to the parent swipe gesture.
        if (distance > 12 || elapsed > 500) return;

        const bounds = event.currentTarget.getBoundingClientRect();
        move(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
      }}
      onPointerCancel={() => {
        tapStart.current = null;
      }}
    >
      <img src={`/api/photos/${active.id}`} alt={`${displayName}'s profile photo ${index + 1}`} draggable={false} />
      <div className={styles.photoTop}>
        <span>{index + 1} / {photos.length}</span>
        {active.visibility !== "public" ? <span>{active.visibility === "after_match" ? "After match" : "Private photo"}</span> : null}
      </div>
      {photos.length > 1 ? (
        <>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowLeft}`} onClick={() => move(-1)} aria-label="Previous photo"><ChevronLeftIcon size={22} /></button>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowRight}`} onClick={() => move(1)} aria-label="Next photo"><ChevronRightIcon size={22} /></button>
          <div className={styles.photoDots} aria-hidden="true">
            {photos.map((photo, photoIndex) => (
              <span key={photo.id} className={photoIndex === index ? styles.photoDotActive : undefined} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
