"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./member.module.css";

type Photo = {
  id: string;
  visibility: "public" | "after_match" | "approval_required";
};

export default function MemberPhotoCarousel({ photos, displayName }: { photos: Photo[]; displayName: string }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const active = photos[index];

  if (!active) return <div className={styles.photoPlaceholder}>{displayName.charAt(0).toUpperCase()}</div>;

  function move(direction: -1 | 1) {
    setIndex((current) => (current + direction + photos.length) % photos.length);
  }

  return (
    <div
      className={styles.photoCarousel}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        if (start) {
          const touch = event.changedTouches[0];
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
        }
        touchStart.current = null;
      }}
    >
      <img src={`/api/photos/${active.id}`} alt={`${displayName}'s profile photo ${index + 1}`} />
      <div className={styles.photoMeta}>
        <span>{index + 1} / {photos.length}</span>
        {active.visibility !== "public" ? (
          <span>{active.visibility === "after_match" ? "After match" : "Private"}</span>
        ) : null}
      </div>

      {photos.length > 1 ? (
        <>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowLeft}`} onClick={() => move(-1)} aria-label="Previous photo">
            <ChevronLeft size={22} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
          </button>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowRight}`} onClick={() => move(1)} aria-label="Next photo">
            <ChevronRight size={22} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
          </button>
          <div className={styles.photoDots} aria-hidden="true">
            {photos.map((photo, photoIndex) => <span key={photo.id} className={photoIndex === index ? styles.photoDotActive : undefined} />)}
          </div>
        </>
      ) : null}
    </div>
  );
}
