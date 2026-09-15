"use client";

import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./swipeable-card.module.css";

type SwipeAction = "interest" | "pass";
type GestureIntent = "horizontal" | "vertical-up" | null;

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
  const likeStampRef = useRef<HTMLDivElement>(null);
  const passStampRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const startSide = useRef<1 | -1>(1);
  const verticalDirection = useRef<1 | -1>(1);
  const last = useRef({ x: 0, time: 0 });
  const gestureIntent = useRef<GestureIntent>(null);
  const velocityX = useRef(0);
  const xRef = useRef(0);
  const cardWidth = useRef(360);
  const transitionMsRef = useRef(0);
  const previewAction = useRef<SwipeAction | null>(null);
  const didDrag = useRef(false);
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
    const progress = Math.min(1, Math.abs(x) / Math.max(105, width * 0.29));
    const rotation = Math.max(-7, Math.min(7, (x / width) * 9));

    root.style.transform = `translate3d(${x}px,0,0) rotate(${rotation}deg)`;
    root.style.transition = transitionMsRef.current
      ? `transform ${transitionMsRef.current}ms cubic-bezier(.18,.78,.24,1)`
      : "none";
    root.style.setProperty("--tunu-swipe-progress", String(progress));

    if (Math.abs(x) >= 1) root.dataset.swipeAction = x > 0 ? "interest" : "pass";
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
        ? `transform ${duration}ms cubic-bezier(.18,.78,.24,1)`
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
    setTransition(280);
    moveTo(0);
  }

  useEffect(() => {
    function reset(event: Event) {
      const detail = (event as CustomEvent<{ targetUserId?: string }>).detail;
      if (detail?.targetUserId !== targetUserId) return;
      pointerId.current = null;
      gestureIntent.current = null;
      didDrag.current = false;
      velocityX.current = 0;
      setSwipePreview(null);
      setExiting(false);
      setDragging(false);
      setTransition(260);
      moveTo(0);
    }
    window.addEventListener("tunu:swipe-reset", reset);
    return () => {
      window.removeEventListener("tunu:swipe-reset", reset);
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
    startSide.current = rect && event.clientX < rect.left + rect.width / 2 ? -1 : 1;
    verticalDirection.current = startSide.current;
    last.current = { x: 0, time: performance.now() };
    gestureIntent.current = null;
    velocityX.current = 0;
    didDrag.current = false;
    setSwipePreview(null);
    setTransition(0);

    // Do not capture the pointer yet. A simple tap must remain targeted at the
    // photo carousel so its left/right tap zones can change photos. Capture is
    // only needed once we know the user is actually swiping the card.
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId || exiting) return;

    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!gestureIntent.current) {
      if (Math.max(absX, absY) < 5) return;

      if (absX >= 7 && absX >= absY * 0.62) {
        gestureIntent.current = "horizontal";
      } else if (dy <= -14 && absY >= 14) {
        gestureIntent.current = "vertical-up";
        verticalDirection.current = absX >= 4 ? (dx >= 0 ? 1 : -1) : startSide.current;
      } else {
        return;
      }

      try {
        rootRef.current?.setPointerCapture(event.pointerId);
      } catch {}
      setDragging(true);
    }

    event.preventDefault();
    didDrag.current = true;

    const width = cardWidth.current;
    const nextX = gestureIntent.current === "vertical-up"
      ? verticalDirection.current * Math.min(width * 0.82, Math.max(absX * 1.35, Math.max(0, absY - 8) * 0.62))
      : dx;

    const now = performance.now();
    const dt = Math.max(1, now - last.current.time);
    const instantVelocity = (nextX - last.current.x) / dt;
    velocityX.current = velocityX.current * 0.64 + instantVelocity * 0.36;
    last.current = { x: nextX, time: now };
    moveTo(nextX);
    setSwipePreview(nextX >= 0 ? "interest" : "pass");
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
    const threshold = Math.min(118, width * 0.25);
    const projected = currentX + velocityX.current * 180;
    const commit = Math.abs(currentX) >= threshold || (Math.abs(currentX) > 34 && Math.abs(projected) >= threshold);

    if (!commit) {
      gestureIntent.current = null;
      settleBack();
      return;
    }

    const direction = (Math.abs(projected) > Math.abs(currentX) ? projected : currentX) >= 0 ? 1 : -1;
    const action: SwipeAction = direction > 0 ? "interest" : "pass";
    const destination = direction * (window.innerWidth + width * 0.85);
    const remaining = Math.max(180, Math.abs(destination - currentX));
    const speed = Math.max(0.85, Math.abs(velocityX.current));
    const duration = Math.round(Math.max(240, Math.min(500, remaining / speed)));

    setSwipePreview(action);
    setDragging(false);
    setExiting(true);
    setTransition(duration);
    moveTo(destination);

    const detail: SwipeRequest = { targetUserId, action, duration };
    window.dispatchEvent(new CustomEvent<SwipeRequest>("tunu:swipe-action", { detail }));
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    gestureIntent.current = null;
    velocityX.current = 0;
    if (didDrag.current) settleBack();
    else {
      setSwipePreview(null);
      setDragging(false);
    }
  }

  const initialStyle = {
    transform: "translate3d(0,0,0) rotate(0deg)",
    transition: "none",
    "--tunu-swipe-progress": 0,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`${styles.shell} ${dragging ? styles.dragging : ""} ${exiting ? styles.exiting : ""}`}
      style={initialStyle}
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
