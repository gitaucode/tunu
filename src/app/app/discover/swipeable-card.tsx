"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./discover.module.css";

type SwipeAction = "interest" | "pass";

type Props = {
  targetUserId: string;
  children: ReactNode;
};

type SwipeRequest = {
  targetUserId: string;
  action: SwipeAction;
  duration: number;
};

export default function SwipeableCard({ targetUserId, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0, time: 0 });
  const last = useRef({ x: 0, time: 0 });
  const horizontalIntent = useRef<boolean | null>(null);
  const velocityX = useRef(0);
  const didDrag = useRef(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [transitionMs, setTransitionMs] = useState(0);

  useEffect(() => {
    function reset(event: Event) {
      const detail = (event as CustomEvent<{ targetUserId?: string }>).detail;
      if (detail?.targetUserId !== targetUserId) return;
      setExiting(false);
      setDragging(false);
      setTransitionMs(260);
      setX(0);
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
    start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
    last.current = { x: event.clientX, time: performance.now() };
    horizontalIntent.current = null;
    velocityX.current = 0;
    didDrag.current = false;
    setTransitionMs(0);
    rootRef.current?.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId || exiting) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;

    if (horizontalIntent.current === null && Math.max(Math.abs(dx), Math.abs(dy)) > 7) {
      horizontalIntent.current = Math.abs(dx) > Math.abs(dy) * 1.08;
      if (!horizontalIntent.current) {
        pointerId.current = null;
        try { rootRef.current?.releasePointerCapture(event.pointerId); } catch {}
        return;
      }
      setDragging(true);
    }

    if (!horizontalIntent.current) return;
    event.preventDefault();
    didDrag.current = true;

    const now = performance.now();
    const dt = Math.max(1, now - last.current.time);
    const instantVelocity = (event.clientX - last.current.x) / dt;
    velocityX.current = velocityX.current * 0.68 + instantVelocity * 0.32;
    last.current = { x: event.clientX, time: now };
    setX(dx);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    try { rootRef.current?.releasePointerCapture(event.pointerId); } catch {}

    if (!horizontalIntent.current || !didDrag.current) {
      setDragging(false);
      return;
    }

    const width = rootRef.current?.getBoundingClientRect().width || 360;
    const threshold = Math.min(126, width * 0.27);
    const projected = x + velocityX.current * 165;
    const commit = Math.abs(x) >= threshold || (Math.abs(x) > 42 && Math.abs(projected) >= threshold);

    if (!commit) {
      setDragging(false);
      setTransitionMs(280);
      setX(0);
      return;
    }

    const direction = (Math.abs(projected) > Math.abs(x) ? projected : x) >= 0 ? 1 : -1;
    const action: SwipeAction = direction > 0 ? "interest" : "pass";
    const destination = direction * (window.innerWidth + width * 0.75);
    const remaining = Math.max(180, Math.abs(destination - x));
    const speed = Math.max(0.9, Math.abs(velocityX.current));
    const duration = Math.round(Math.max(230, Math.min(460, remaining / speed)));

    setDragging(false);
    setExiting(true);
    setTransitionMs(duration);
    setX(destination);

    const detail: SwipeRequest = { targetUserId, action, duration };
    window.dispatchEvent(new CustomEvent<SwipeRequest>("tunu:swipe-action", { detail }));
  }

  const width = rootRef.current?.getBoundingClientRect().width || 360;
  const progress = Math.min(1, Math.abs(x) / Math.max(120, width * 0.32));
  const rotation = Math.max(-7, Math.min(7, (x / width) * 9));

  return (
    <div
      ref={rootRef}
      className={`${styles.swipeCardShell} ${dragging ? styles.swipeDragging : ""} ${exiting ? styles.swipeExiting : ""}`}
      style={{
        transform: `translate3d(${x}px,0,0) rotate(${rotation}deg)`,
        transition: transitionMs ? `transform ${transitionMs}ms cubic-bezier(.18,.78,.24,1), opacity ${Math.min(260, transitionMs)}ms ease` : "none",
        opacity: exiting ? 0.15 : 1,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onClickCapture={(event) => {
        if (!didDrag.current) return;
        event.preventDefault();
        event.stopPropagation();
        resetTimer.current = setTimeout(() => { didDrag.current = false; }, 0);
      }}
    >
      <div className={`${styles.swipeStamp} ${styles.swipeLike}`} style={{ opacity: x > 0 ? progress : 0 }}>LIKE</div>
      <div className={`${styles.swipeStamp} ${styles.swipePass}`} style={{ opacity: x < 0 ? progress : 0 }}>PASS</div>
      {children}
    </div>
  );
}
