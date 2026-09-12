"use client";

import { useState } from "react";
import styles from "./discover.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

export default function DiscoverPhotoCarousel({ photos, displayName }: { photos: Photo[]; displayName: string }) {
  const [index, setIndex] = useState(0);
  const active = photos[index];
  if (!active) return null;

  function move(direction: -1 | 1) {
    setIndex((current) => (current + direction + photos.length) % photos.length);
  }

  return (
    <div className={styles.photoCarousel}>
      <img src={`/api/photos/${active.id}`} alt={`${displayName}'s profile photo ${index + 1}`} />
      <div className={styles.photoTop}>
        <span>{index + 1} / {photos.length}</span>
        {active.visibility !== "public" ? <span>{active.visibility === "after_match" ? "After match" : "Private photo"}</span> : null}
      </div>
      {photos.length > 1 ? (
        <>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowLeft}`} onClick={() => move(-1)} aria-label="Previous photo">‹</button>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowRight}`} onClick={() => move(1)} aria-label="Next photo">›</button>
          <div className={styles.photoDots} aria-hidden="true">{photos.map((photo, photoIndex) => <span key={photo.id} className={photoIndex === index ? styles.photoDotActive : undefined} />)}</div>
        </>
      ) : null}
    </div>
  );
}
