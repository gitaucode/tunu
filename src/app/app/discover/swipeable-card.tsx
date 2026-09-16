"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./swipeable-card.module.css";

type SwipeAction = "interest" | "pass";
type GestureIntent = "horizontal" | null;

type Props = {
  targetUserId: string;
  children: ReactNode;
};

type SwipeRequest = {
  targetUserId: string;
  action: SwipeAction;
  duration: number;
  source?: "gesture" | "control" | "detail";
};

type SwipePreview = {
  targetUserId: string;
  action: SwipeAction | null;
};

export default function SwipeableCard({ targetUserId, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const likeStampRef = useRef<HTMLDivElement>(null);
  const passStampRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const last = useRef({ x: 0, time: 0 });
  const gestureIntent = useRef<GestureIntent>(null);
  const velocityX = useRef(0);
  const xRef = useRef(0);
  const cardWidth = useRef(360);
  const transitionMsRef = useRef(0);
  const previewAction = useRef<SwipeAction | null>(null);
  const didDrag = useRef(false);
  const crossedThreshold = useRef(false);
  const exitingRef = useRef(false);
  const visualFrame = useRef<number | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState(false);

  function renderVisual() {
    visualFrame.current = null;
    const root = rootRef.current;
    if (!root) return;

    const x = xRef.current;
    const width = Math.max(1, cardWidth.current);
    const threshold = Math.min(142, Math.max(112, width * 0.32));
    const progress = Math.min(1, Math.abs(x) / threshold);
    const rotation = Math.sign(x) * 6.5 * Math.pow(progress, 1.35);

    root.style.transform = `translate3d(${x}px,0,0) rotate(${rotation}deg)`;
    root.style.transition = transitionMsRef.current
      ? `transform ${transitionMsRef.current}ms cubic-bezier(.2,.78,.22,1)`
      : "none";
    root.style.setProperty("--tunu-swipe-progress", String(progress));

    if (Math.abs(x) >= 16) root.dataset.swipeAction = x > 0 ? "interest" : "pass";
    else delete root.dataset.swipeAction;

    if (likeStampRef.current) likeStampRef.current.style.opacity = x > 0 ? String(progress) : "0";
    if (passStampRef.current) passStampRef.current.style.opacity = x < 0 ? String(progress) : "0";
  }

  function moveTo(nextX: number) {
    xRef.current = nextX;
    if (visualFrame.current == null) {
      visualFrame.current = window.requestAnimationFrame(renderVisual);
    }
  }

  function setTransition(duration: number) {
    transitionMsRef.current = duration;
    const root = rootRef.current;
    if (root) {
      root.style.transition = duration
        ? `transform ${duration}ms cubic-bezier(.2,.78,.22,1)`
        : "none";
    }
  }

  function setSwipePreview(action: SwipeAction | null) {
    if (previewAction.current === action) return;
    previewAction.current = action;
    const detail: SwipePreview = { targetUserId, action };
    window.dispatchEvent(new CustomEvent<SwipePreview>("tunu:swipe-preview", { detail }));
  }

  function settleBack() {
    setSwipePreview(null);
    setDragging(false);
    crossedThreshold.current = false;
    setTransition(230);
    moveTo(0);
  }

  function animateExit(action: SwipeAction, duration: number) {
    const rect = rootRef.current?.getBoundingClientRect();
    const width = rect?.width || cardWidth.current || 360;
    cardWidth.current = width;
    const direction = action === "interest" ? 1 : -1;
    const destination = direction * (window.innerWidth + width * 0.9);

    setSwipePreview(action);
    setDragging(false);
    exitingRef.current = true;
    setExiting(true);
    setTransition(duration);
    moveTo(destination);
  }

  useEffect(() => {
    function reset(event: Event) {
      const detail = (event as CustomEvent<{ targetUserId?: string }>).detail;
      if (detail?.targetUserId !== targetUserId) return;
      pointerId.current = null;
      gestureIntent.current = null;
      didDrag.current = false;
      crossedThreshold.current = false;
      velocityX.current = 0;
      exitingRef.current = false;
      setSwipePreview(null);
      setExiting(false);
      setDragging(false);
      setTransition(230);
      moveTo(0);
    }

    function externalSwipe(event: Event) {
      const detail = (event as CustomEvent<SwipeRequest>).detail;
      if (!detail || detail.targetUserId !== targetUserId || detail.source === "gesture" || exitingRef.current) return;
      animateExit(detail.action, Math.max(180, detail.duration || 240));
    }

    window.addEventListener("tunu:swipe-reset", reset);
    window.addEventListener("tunu:swipe-action", externalSwipe);
    return () => {
      window.removeEventListener("tunu:swipe-reset", reset);
      window.removeEventListener("tunu:swipe-action", externalSwipe);
      if (resetTimer.current) clearTimeout(resetTimer.current);
      if (visualFrame.current != null) window.cancelAnimationFrame(visualFrame.current);
    };
  }, [targetUserId]);

  function isInteractive(target: EventTarget | null) {
    return target instanceof Element && Boolean(target.closest("button,a,input,textarea,select,[data-no-swipe]"));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (exiting || isInteractive(event.target)) return;

    const rect = rootRef.current?.getBoundingClientRect();
    cardWidth.current = rect?.width || 360;
    pointerId.current = event.pointerId;
    start.current = { x: event.clientX, y: event.clientY };
    last.current = { x: 0, time: performance.now() };
    gestureIntent.current = null;
    velocityX.current = 0;
    didDrag.current = false;
    crossedThreshold.current = false;
    setSwipePreview(null);
    setTransition(0);

    // Keep taps available to the photo carousel. Capture only after the gesture
    // has clearly declared horizontal intent.
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId || exiting) return;

    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!gestureIntent.current) {
      if (Math.max(absX, absY) < 8) return;

      // A like/pass should only come from a deliberate sideways gesture.
      // Vertical movement, including an upward flick, never converts to a swipe.
      if (absX < 10 || absX < absY * 1.15) return;

      gestureIntent.current = "horizontal";
      try {
        rootRef.current?.setPointerCapture(event.pointerId);
      } catch {}
      setDragging(true);
    }

    event.preventDefault();
    didDrag.current = true;

    const width = cardWidth.current;
    const threshold = Math.min(142, Math.max(112, width * 0.32));
    const nextX = dx;
    const now = performance.now();
    const dt = Math.max(1, now - last.current.time);
    const instantVelocity = (nextX - last.current.x) / dt;
    velocityX.current = velocityX.current * 0.68 + instantVelocity * 0.32;
    last.current = { x: nextX, time: now };
    moveTo(nextX);

    if (Math.abs(nextX) >= 16) setSwipePreview(nextX > 0 ? "interest" : "pass");
    else setSwipePreview(null);

    const overThreshold = Math.abs(nextX) >= threshold;
    if (overThreshold && !crossedThreshold.current) {
      crossedThreshold.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(8);
    } else if (!overThreshold && crossedThreshold.current) {
      crossedThreshold.current = false;
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;

    pointerId.current = null;
    try {
      if (rootRef.current?.hasPointerCapture(event.pointerId)) {
        rootRef.current.releasePointerCapture(event.pointerId);
      }
    } catch {}

    if (!gestureIntent.current || !didDrag.current) {
      setSwipePreview(null);
      setDragging(false);
      return;
    }

    const currentX = xRef.current;
    const width = cardWidth.current;
    const threshold = Math.min(142, Math.max(112, width * 0.32));
    const projected = currentX + velocityX.current * 150;
    const deliberateFlick = Math.abs(currentX) >= Math.min(82, threshold * 0.68)
      && Math.abs(velocityX.current) >= 0.72
      && Math.abs(projected) >= threshold * 1.08;
    const commit = Math.abs(currentX) >= threshold || deliberateFlick;

    if (!commit) {
      gestureIntent.current = null;
      settleBack();
      return;
    }

    const direction = (Math.abs(projected) > Math.abs(currentX) ? projected : currentX) >= 0 ? 1 : -1;
    const action: SwipeAction = direction > 0 ? "interest" : "pass";
    const destination = direction * (window.innerWidth + width * 0.9);
    const remaining = Math.max(180, Math.abs(destination - currentX));
    const speed = Math.max(1.1, Math.abs(velocityX.current));
    const duration = Math.round(Math.max(210, Math.min(360, remaining / speed)));

    setSwipePreview(action);
    setDragging(false);
    exitingRef.current = true;
    setExiting(true);
    setTransition(duration);
    moveTo(destination);

    const detail: SwipeRequest = { targetUserId, action, duration, source: "gesture" };
    window.dispatchEvent(new CustomEvent<SwipeRequest>("tunu:swipe-action", { detail }));
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    gestureIntent.current = null;
    velocityX.current = 0;
    crossedThreshold.current = false;
    if (didDrag.current) settleBack();
    else {
      setSwipePreview(null);
      setDragging(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={`${styles.shell} ${dragging ? styles.dragging : ""} ${exiting ? styles.exiting : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={cancel}
      onClickCapture={(event) => {
        if (!didDrag.current) return;
        event.preventDefault();
        event.stopPropagation();
        resetTimer.current = setTimeout(() => { didDrag.current = false; }, 0);
      }}
    >
      <div ref={likeStampRef} className={`${styles.stamp} ${styles.like}`} style={{ opacity: 0 }}>LIKE</div>
      <div ref={passStampRef} className={`${styles.stamp} ${styles.pass}`} style={{ opacity: 0 }}>PASS</div>
      {children}
    </div>
  );
}
