"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import styles from "./pull-to-refresh.module.css";

const TRIGGER_DISTANCE = 88;
const MAX_VISUAL_DISTANCE = 64;
const REFRESH_COOLDOWN_MS = 1200;

function routeSupportsPullToRefresh(pathname: string) {
  return pathname === "/app/discover"
    || pathname === "/app/matches"
    || pathname === "/app/messages"
    || pathname === "/app/notifications"
    || pathname === "/app/likes"
    || pathname.startsWith("/app/member/");
}

function isActiveConversation(pathname: string) {
  if (pathname !== "/app/messages" || typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("conversation");
}

export default function PullToRefresh() {
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [distance, setDistance] = useState(0);
  const [progress, setProgress] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startY = useRef(0);
  const startX = useRef(0);
  const rawDistance = useRef(0);
  const tracking = useRef(false);
  const lastRefreshAt = useRef(0);
  const refreshStartedAt = useRef(0);
  const sawPending = useRef(false);

  const resetPull = () => {
    tracking.current = false;
    rawDistance.current = 0;
    setDistance(0);
    setProgress(0);
  };

  useEffect(() => {
    resetPull();
  }, [pathname]);

  useEffect(() => {
    if (!refreshing) return;
    if (isPending) {
      sawPending.current = true;
      return;
    }

    const elapsed = performance.now() - refreshStartedAt.current;
    const minimumVisibleMs = 420;
    const delay = sawPending.current
      ? Math.max(0, minimumVisibleMs - elapsed)
      : Math.max(0, 850 - elapsed);

    const timer = window.setTimeout(() => {
      setRefreshing(false);
      sawPending.current = false;
      resetPull();
    }, delay);

    return () => window.clearTimeout(timer);
  }, [isPending, refreshing]);

  useEffect(() => {
    if (!routeSupportsPullToRefresh(pathname)) return;

    function canStartPull() {
      if (refreshing) return false;
      if (isActiveConversation(pathname)) return false;
      if (window.scrollY > 1) return false;
      if (Date.now() - lastRefreshAt.current < REFRESH_COOLDOWN_MS) return false;
      return true;
    }

    function onTouchStart(event: TouchEvent) {
      if (event.touches.length !== 1 || !canStartPull()) return;
      const touch = event.touches[0];
      startY.current = touch.clientY;
      startX.current = touch.clientX;
      rawDistance.current = 0;
      tracking.current = true;
    }

    function onTouchMove(event: TouchEvent) {
      if (!tracking.current || event.touches.length !== 1) return;
      if (window.scrollY > 1) {
        resetPull();
        return;
      }

      const touch = event.touches[0];
      const dy = touch.clientY - startY.current;
      const dx = touch.clientX - startX.current;

      if (dy <= 0) {
        resetPull();
        return;
      }

      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
        resetPull();
        return;
      }

      if (dy < 6) return;

      event.preventDefault();
      rawDistance.current = dy;
      setDistance(Math.min(MAX_VISUAL_DISTANCE, dy * 0.46));
      setProgress(Math.min(1, dy / TRIGGER_DISTANCE));
    }

    function finishGesture() {
      if (!tracking.current) return;
      const shouldRefresh = rawDistance.current >= TRIGGER_DISTANCE;
      tracking.current = false;

      if (!shouldRefresh) {
        resetPull();
        return;
      }

      lastRefreshAt.current = Date.now();
      refreshStartedAt.current = performance.now();
      sawPending.current = false;
      setRefreshing(true);
      setDistance(42);
      setProgress(1);
      startTransition(() => router.refresh());
    }

    function onTouchEnd() {
      finishGesture();
    }

    function onTouchCancel() {
      resetPull();
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [pathname, refreshing, router, startTransition]);

  if ((!distance && !refreshing) || !routeSupportsPullToRefresh(pathname)) return null;

  const ready = progress >= 1;
  const label = refreshing ? "Refreshing" : ready ? "Release to refresh" : "Pull to refresh";

  return (
    <div
      className={`${styles.indicator} ${ready ? styles.ready : ""} ${refreshing ? styles.refreshing : ""}`}
      style={{ "--pull-distance": `${distance}px`, "--pull-progress": progress } as CSSProperties}
      role="status"
      aria-live="polite"
    >
      <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
