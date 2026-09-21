"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/directional-icons";
import styles from "./discover.module.css";
import immersiveStyles from "./discover-photo-carousel.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type TapStart = {
  pointerId: number;
  x: number;
  y: number;
  time: number;
};

type Props = {
  photos: Photo[];
  displayName: string;
  preloadNext?: boolean;
  priority?: boolean;
  variant?: "card" | "immersive";
  activeIndex?: number;
  onIndexChange?: (index: number) => void;
};

function photoSrc(id: string) {
  return `/api/photos/${id}`;
}

function normalizeIndex(index: number, length: number) {
  if (!length) return 0;
  return ((index % length) + length) % length;
}

export default function DiscoverPhotoCarousel({
  photos,
  displayName,
  preloadNext = true,
  priority = false,
  variant = "card",
  activeIndex,
  onIndexChange,
}: Props) {
  const controlled = typeof activeIndex === "number";
  const controlledIndex = normalizeIndex(activeIndex ?? 0, photos.length);
  const [internalIndex, setInternalIndex] = useState(controlledIndex);
  const index = controlled ? controlledIndex : normalizeIndex(internalIndex, photos.length);
  const indexRef = useRef(index);
  const tapStart = useRef<TapStart | null>(null);
  const readyPhotos = useRef<Set<string>>(new Set());
  const preloaders = useRef<Map<string, HTMLImageElement>>(new Map());
  const navigationToken = useRef(0);
  const active = photos[index];

  const mountedPhotos = useMemo(() => {
    if (!photos.length) return [];
    const indexes = photos.length === 1
      ? [index]
      : [normalizeIndex(index - 1, photos.length), index, normalizeIndex(index + 1, photos.length)];
    const seen = new Set<string>();
    return indexes.map((photoIndex) => ({ photo: photos[photoIndex], photoIndex }))
      .filter(({ photo }) => Boolean(photo) && !seen.has(photo.id) && seen.add(photo.id));
  }, [index, photos]);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    navigationToken.current += 1;
    readyPhotos.current.clear();
    preloaders.current.clear();
    const nextIndex = normalizeIndex(activeIndex ?? 0, photos.length);
    indexRef.current = nextIndex;
    if (!controlled) setInternalIndex(nextIndex);
  }, [photos, controlled]);

  useEffect(() => {
    if (!preloadNext || photos.length <= 1) return;

    const adjacent = [
      photos[normalizeIndex(index - 1, photos.length)],
      photos[normalizeIndex(index + 1, photos.length)],
    ].filter((photo): photo is Photo => Boolean(photo));

    for (const photo of adjacent) {
      if (readyPhotos.current.has(photo.id) || preloaders.current.has(photo.id)) continue;
      const image = new Image();
      image.decoding = "async";
      const markReady = () => readyPhotos.current.add(photo.id);
      image.addEventListener("load", markReady, { once: true });
      image.src = photoSrc(photo.id);
      if (image.complete && image.naturalWidth > 0) markReady();
      preloaders.current.set(photo.id, image);
    }
  }, [index, photos, preloadNext]);

  useEffect(() => () => {
    navigationToken.current += 1;
    preloaders.current.clear();
    readyPhotos.current.clear();
  }, []);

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

  function commitIndex(nextIndex: number) {
    const normalized = normalizeIndex(nextIndex, photos.length);
    indexRef.current = normalized;
    if (!controlled) setInternalIndex(normalized);
    onIndexChange?.(normalized);
  }

  async function move(direction: -1 | 1) {
    if (photos.length <= 1) return;
    const targetIndex = normalizeIndex(indexRef.current + direction, photos.length);
    const target = photos[targetIndex];
    if (!target) return;

    const token = ++navigationToken.current;
    const ready = await waitUntilReady(target);
    if (!ready || token !== navigationToken.current) return;

    commitIndex(targetIndex);
  }

  const immersive = variant === "immersive";

  return (
    <div
      className={`${styles.photoCarousel} ${immersive ? immersiveStyles.immersive : ""}`}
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
        void move(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
      }}
      onPointerCancel={() => {
        tapStart.current = null;
      }}
    >
      {mountedPhotos.map(({ photo, photoIndex }) => {
        const isActive = photoIndex === index;
        return (
          <img
            key={photo.id}
            src={photoSrc(photo.id)}
            alt={isActive ? `${displayName}'s profile photo ${index + 1}` : ""}
            aria-hidden={isActive ? undefined : true}
            draggable={false}
            decoding="async"
            loading={isActive && priority ? "eager" : "lazy"}
            fetchPriority={isActive && priority ? "high" : "low"}
            style={{
              position: "absolute",
              inset: 0,
              opacity: isActive ? 1 : 0,
              pointerEvents: "none",
            }}
            onLoad={() => readyPhotos.current.add(photo.id)}
          />
        );
      })}

      {immersive && photos.length > 1 ? (
        <div className={immersiveStyles.progress} aria-hidden="true">
          {photos.map((photo, photoIndex) => (
            <span key={photo.id} className={photoIndex === index ? immersiveStyles.active : undefined} />
          ))}
        </div>
      ) : null}

      <div className={`${styles.photoTop} ${immersive ? immersiveStyles.top : ""}`}>
        {!immersive ? <span>{index + 1} / {photos.length}</span> : <span className={immersiveStyles.count}>{index + 1} / {photos.length}</span>}
        {active.visibility !== "public" ? <span>{active.visibility === "after_match" ? "Reveals after matching" : "Shared with approval"}</span> : null}
      </div>

      {photos.length > 1 && !immersive ? (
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
