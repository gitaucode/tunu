"use client";

import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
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
};

type SwipePreview = {
  targetUserId: string;
  action: SwipeAction | null;
};

export default function SwipeableCard({ targetUserId, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const last = useRef({ x: 0, time: 0 });
  const gestureIntent = useRef<GestureIntent>(null);
  const velocityX = useRef(0);
  const xRef = useRef(0);
  const previewAction = useRef<SwipeAction | null>(null);
  const didDrag = useRef(false);
  const crossedThreshold = useRef(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [transitionMs, setTransitionMs] = useState(0);

  function moveTo(nextX: number) {
    xRef.current = nextX;
    setX(nextX);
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
    setTransitionMs(230);
    moveTo(0);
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
      setSwipePreview(null);
      setExiting(false);
      setDragging(false);
      setTransitionMs(230);
      moveTo(0);
    }
    window.addEventListener("tunu:swipe-reset", reset);
    return () => {
      window.removeEventListener("tunu:swipe-reset", reset);
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, [targetUserId]);

  function isInteractive(target: EventTarget | null) {
    return target instanceof Element && Boolean(target.closest("button,a,input,textarea,select,[data-no-swipe]"));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (exiting || isInteractive(event.target)) return;

    pointerId.current = event.pointerId;
    start.current = { x: event.clientX, y: event.clientY };
    last.current = { x: 0, time: performance.now() };
    gestureIntent.current = null;
    velocityX.current = 0;
    didDrag.current = false;
    crossedThreshold.current = false;
    setSwipePreview(null);
    setTransitionMs(0);

    // Keep taps available to the photo carousel. We only capture once the
    // gesture has clearly declared horizontal intent.
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId || exiting) return;

    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!gestureIntent.current) {
      if (Math.max(absX, absY) < 8) return;

      // A swipe should be an intentional sideways gesture. Vertical movement,
      // including an upward flick, never converts into a like/pass.
      if (absX < 10 || absX < absY * 1.15) return;

      gestureIntent.current = "horizontal";
      try {
        rootRef.current?.setPointerCapture(event.pointerId);
      } catch {}
      setDragging(true);
    }

    event.preventDefault();
    didDrag.current = true;

    const width = rootRef.current?.getBoundingClientRect().width || 360;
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
    const width = rootRef.current?.getBoundingClientRect().width || 360;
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
    setExiting(true);
    setTransitionMs(duration);
    moveTo(destination);

    const detail: SwipeRequest = { targetUserId, action, duration };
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

  const width = rootRef.current?.getBoundingClientRect().width || 360;
  const threshold = Math.min(142, Math.max(112, width * 0.32));
  const progress = Math.min(1, Math.abs(x) / threshold);
  const rotation = Math.sign(x) * 6.5 * Math.pow(progress, 1.35);
  const visualAction: SwipeAction | undefined = Math.abs(x) >= 16 ? (x > 0 ? "interest" : "pass") : undefined;
  const swipeStyle = {
    transform: `translate3d(${x}px,0,0) rotate(${rotation}deg)`,
    transition: transitionMs ? `transform ${transitionMs}ms cubic-bezier(.2,.78,.22,1)` : "none",
    "--tunu-swipe-progress": progress,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`${styles.shell} ${dragging ? styles.dragging : ""} ${exiting ? styles.exiting : ""}`}
      data-swipe-action={visualAction}
      style={swipeStyle}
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
      <div className={`${styles.stamp} ${styles.like}`} style={{ opacity: x > 0 ? progress : 0 }}>LIKE</div>
      <div className={`${styles.stamp} ${styles.pass}`} style={{ opacity: x < 0 ? progress : 0 }}>PASS</div>
      {children}
    </div>
  );
}
