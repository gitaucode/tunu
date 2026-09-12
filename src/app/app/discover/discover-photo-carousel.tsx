"use client";

import { useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/directional-icons";
import styles from "./discover.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

export default function DiscoverPhotoCarousel({ photos, displayName }: { photos: Photo[]; displayName: string }) {
  const touchStart = useRef<{x:number;y:number} | null>(null);
  const [index, setIndex] = useState(0);
  const active = photos[index];
  if (!active) return null;

  function move(direction: -1 | 1) {
    setIndex((current) => (current + direction + photos.length) % photos.length);
  }

  return (
    <div className={styles.photoCarousel} onTouchStart={e => { touchStart.current = {x:e.touches[0].clientX,y:e.touches[0].clientY}; }} onTouchEnd={e => { const start=touchStart.current; if(start){const dx=e.changedTouches[0].clientX-start.x; const dy=e.changedTouches[0].clientY-start.y; if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);} touchStart.current=null; }}>
      <img src={`/api/photos/${active.id}`} alt={`${displayName}'s profile photo ${index + 1}`} />
      <div className={styles.photoTop}>
        <span>{index + 1} / {photos.length}</span>
        {active.visibility !== "public" ? <span>{active.visibility === "after_match" ? "After match" : "Private photo"}</span> : null}
      </div>
      {photos.length > 1 ? (
        <>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowLeft}`} onClick={() => move(-1)} aria-label="Previous photo"><ChevronLeftIcon size={22} /></button>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowRight}`} onClick={() => move(1)} aria-label="Next photo"><ChevronRightIcon size={22} /></button>
          <div className={styles.photoDots} aria-hidden="true">{photos.map((photo, photoIndex) => <span key={photo.id} className={photoIndex === index ? styles.photoDotActive : undefined} />)}</div>
        </>
      ) : null}
    </div>
  );
}
