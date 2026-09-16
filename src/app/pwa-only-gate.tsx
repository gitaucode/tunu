"use client";

import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { MARKETING_URL } from "@/lib/public-urls";

const PWA_ONLY_PATHS = [
  "/app",
  "/login",
  "/signup",
  "/onboarding",
  "/forgot-password",
  "/account-restricted",
];

function isPwaOnlyPath(pathname: string) {
  return PWA_ONLY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isStandalonePwa() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches
    || window.matchMedia("(display-mode: fullscreen)").matches
    || navigatorWithStandalone.standalone === true;
}

export default function PwaOnlyGate({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const protectedPath = useMemo(() => isPwaOnlyPath(pathname || "/"), [pathname]);
  const [allowed, setAllowed] = useState<boolean | null>(protectedPath ? null : true);

  useEffect(() => {
    if (!protectedPath) {
      setAllowed(true);
      return;
    }

    if (process.env.NODE_ENV !== "production" || isStandalonePwa()) {
      setAllowed(true);
      return;
    }

    setAllowed(false);
    window.location.replace(`${MARKETING_URL}/?install=1`);
  }, [protectedPath]);

  // Local development should never wait on the installed-PWA check. Rendering
  // the app immediately also means a failed hydration/dev bundle cannot leave
  // the browser permanently parked on the TUNU splash screen.
  if (process.env.NODE_ENV !== "production" || !protectedPath || allowed === true) return children;

  // While the standalone check is resolving the OS splash covers the screen.
  // After that brief window we show the wordmark so the transition into the
  // app is branded — white background, no cream, not too large.
  if (allowed === null) {
    return (
      <main
        aria-label="TUNU"
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#ffffff",
        }}
      >
        <img
          src="/pwa/tunu-splash-logo-256.png"
          alt="TUNU"
          width={140}
          height={140}
          style={{ display: "block", width: 140, height: "auto" }}
        />
      </main>
    );
  }

  return null;
}
