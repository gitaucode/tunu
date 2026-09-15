"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/directional-icons";
import styles from "./discover.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type TapStart = {
  pointerId: number;
  x: number;
  y: number;
  time: number;
};

function photoSrc(id: string) {
  return `/api/photos/${id}`;
}

export default function DiscoverPhotoCarousel({
  photos,
  displayName,
  preloadNext = true,
  priority = false,
}: {
  photos: Photo[];
  displayName: string;
  preloadNext?: boolean;
  priority?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const tapStart = useRef<TapStart | null>(null);
  const readyPhotos = useRef<Set<string>>(new Set());
  const preloaders = useRef<Map<string, HTMLImageElement>>(new Map());
  const active = photos[index];

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    readyPhotos.current.clear();
    preloaders.current.clear();
    setIndex(0);
    indexRef.current = 0;
  }, [photos]);

  // Eagerly preload the next photo in the current direction so it's ready
  // before the user taps for it.
  useEffect(() => {
    if (!preloadNext || photos.length <= 1) return;
    const nextPhoto = photos[(index + 1) % photos.length];
    if (!nextPhoto || readyPhotos.current.has(nextPhoto.id) || preloaders.current.has(nextPhoto.id)) return;

    const image = new Image();
    image.decoding = "async";
    const markReady = () => readyPhotos.current.add(nextPhoto.id);
    image.addEventListener("load", markReady, { once: true });
    image.src = photoSrc(nextPhoto.id);
    if (image.complete && image.naturalWidth > 0) markReady();
    preloaders.current.set(nextPhoto.id, image);
  }, [index, photos, preloadNext]);

  useEffect(() => () => {
    preloaders.current.clear();
    readyPhotos.current.clear();
  }, []);

  if (!active) return null;

  function move(direction: -1 | 1) {
    if (photos.length <= 1) return;
    const targetIndex = (indexRef.current + direction + photos.length) % photos.length;
    const target = photos[targetIndex];
    if (!target) return;

    // Show the next photo immediately — it's either already cached or will
    // start loading now. Don't block on decode() since that can take 50-200ms
    // on low-end devices and makes taps feel sluggish.
    indexRef.current = targetIndex;
    setIndex(targetIndex);

    // Kick off preloading for the photo after this one in the background.
    const nextAfter = photos[(targetIndex + direction + photos.length) % photos.length];
    if (nextAfter && !readyPhotos.current.has(nextAfter.id) && !preloaders.current.has(nextAfter.id)) {
      const img = new Image();
      img.decoding = "async";
      img.src = photoSrc(nextAfter.id);
      img.addEventListener("load", () => readyPhotos.current.add(nextAfter.id), { once: true });
      preloaders.current.set(nextAfter.id, img);
    }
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
        if (distance > 12 || elapsed > 500) return;

        const bounds = event.currentTarget.getBoundingClientRect();
        move(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
      }}
      onPointerCancel={() => {
        tapStart.current = null;
      }}
    >
      <img
        src={photoSrc(active.id)}
        alt={`${displayName}'s profile photo ${index + 1}`}
        draggable={false}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "low"}
        onLoad={() => readyPhotos.current.add(active.id)}
      />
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
