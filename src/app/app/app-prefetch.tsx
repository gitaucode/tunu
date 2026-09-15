"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const CORE_ROUTES = [
  "/app/swipe",
  "/app/discover",
  "/app/matches",
  "/app/messages",
  "/app/profile",
] as const;

export default function AppPrefetch() {
  const pathname = usePathname();
  const router = useRouter();
  const prefetched = useRef(new Set<string>());

  useEffect(() => {
    const timers: number[] = [];
    let delay = 900;

    for (const route of CORE_ROUTES) {
      if (pathname.startsWith(route) || prefetched.current.has(route)) continue;
      const timer = window.setTimeout(() => {
        router.prefetch(route);
        prefetched.current.add(route);
      }, delay);
      timers.push(timer);
      delay += 350;
    }

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [pathname, router]);

  return null;
}
