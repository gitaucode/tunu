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

export default function DiscoverPhotoCarousel({ photos, displayName, priority = false }: { photos: Photo[]; displayName: string; priority?: boolean }) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const tapStart = useRef<TapStart | null>(null);
  const readyPhotos = useRef<Set<string>>(new Set());
  const preloaders = useRef<Map<string, HTMLImageElement>>(new Map());
  const navigationToken = useRef(0);
  const active = photos[index];

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    navigationToken.current += 1;
    readyPhotos.current.clear();
    preloaders.current.clear();

    const created: HTMLImageElement[] = [];
    const preload = (photo: Photo | undefined) => {
      if (!photo || preloaders.current.has(photo.id)) return;
      const image = new Image();
      image.decoding = "async";
      image.src = photoSrc(photo.id);
      const markReady = () => readyPhotos.current.add(photo.id);
      image.addEventListener("load", markReady);
      if (image.complete && image.naturalWidth > 0) markReady();
      preloaders.current.set(photo.id, image);
      created.push(image);
    };

    // The current image is fetched by the rendered <img>. Warm only its two
    // neighbours instead of downloading an entire six-photo profile at once.
    if (photos.length > 1) preload(photos[1]);
    if (photos.length > 2) preload(photos.at(-1));

    return () => {
      navigationToken.current += 1;
      created.forEach((image) => {
        image.onload = null;
        image.onerror = null;
      });
      preloaders.current.clear();
      readyPhotos.current.clear();
    };
  }, [photos]);

  if (!active) return null;

  async function waitUntilReady(photo: Photo) {
    if (readyPhotos.current.has(photo.id)) return true;

    let image = preloaders.current.get(photo.id);
    if (!image) {
      image = new Image();
      image.decoding = "async";
      image.src = photoSrc(photo.id);
      preloaders.current.set(photo.id, image);
    }

    if (!(image.complete && image.naturalWidth > 0)) {
      const loaded = await new Promise<boolean>((resolve) => {
        const onLoad = () => {
          cleanup();
          resolve(true);
        };
        const onError = () => {
          cleanup();
          resolve(false);
        };
        const cleanup = () => {
          image?.removeEventListener("load", onLoad);
          image?.removeEventListener("error", onError);
        };
        image?.addEventListener("load", onLoad, { once: true });
        image?.addEventListener("error", onError, { once: true });
      });
      if (!loaded) return false;
    }

    try {
      await image.decode();
    } catch {
      // A completed image can still render even when decode() is unavailable or rejects.
    }
    readyPhotos.current.add(photo.id);
    return true;
  }

  async function move(direction: -1 | 1) {
    if (photos.length <= 1) return;
    const targetIndex = (indexRef.current + direction + photos.length) % photos.length;
    const target = photos[targetIndex];
    if (!target) return;

    const token = ++navigationToken.current;
    const ready = await waitUntilReady(target);
    if (!ready || token !== navigationToken.current) return;

    indexRef.current = targetIndex;
    setIndex(targetIndex);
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
        void move(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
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
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowLeft}`} onClick={() => void move(-1)} aria-label="Previous photo"><ChevronLeftIcon size={22} /></button>
          <button type="button" className={`${styles.photoArrow} ${styles.photoArrowRight}`} onClick={() => void move(1)} aria-label="Next photo"><ChevronRightIcon size={22} /></button>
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
