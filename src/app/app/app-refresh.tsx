"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const STALE_AFTER_MS = 5 * 60 * 1000;

export default function AppRefresh() {
  const router = useRouter();
  const lastRefresh = useRef(Date.now());

  useEffect(() => {
    function maybeRefresh() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefresh.current < STALE_AFTER_MS) return;
      if (document.querySelector("dialog[open]") || document.activeElement?.matches("input,textarea,select")) return;
      lastRefresh.current = Date.now();
      router.refresh();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") maybeRefresh();
    }

    window.addEventListener("focus", maybeRefresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", maybeRefresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  return null;
}
