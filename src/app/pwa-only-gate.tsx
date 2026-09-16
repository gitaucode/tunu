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

const STARTUP_SPLASH_MS = 650;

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
  const [splashLogoFailed, setSplashLogoFailed] = useState(false);

  useEffect(() => {
    if (!protectedPath) {
      setAllowed(true);
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      setAllowed(true);
      return;
    }

    if (isStandalonePwa()) {
      // Keep one deliberate branded frame after the OS-generated PWA splash.
      // This is where we can show the full TUNU lockup (icon + wordmark), which
      // the browser-generated native splash cannot render independently from
      // the launcher icon.
      setAllowed(null);
      const timer = window.setTimeout(() => setAllowed(true), STARTUP_SPLASH_MS);
      return () => window.clearTimeout(timer);
    }

    setAllowed(false);
    window.location.replace(`${MARKETING_URL}/?install=1`);
  }, [protectedPath]);

  // Local development should never wait on the installed-PWA check.
  if (process.env.NODE_ENV !== "production" || !protectedPath || allowed === true) return children;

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
        {splashLogoFailed ? (
          <div style={{ display: "grid", placeItems: "center", gap: 10 }}>
            <img
              src="/pwa/tunu-192.png?v=3"
              alt=""
              width={72}
              height={72}
              style={{ display: "block", width: 72, height: 72 }}
            />
            <span style={{ color: "#33203a", fontSize: 34, fontWeight: 800, letterSpacing: -2 }}>tunu</span>
          </div>
        ) : (
          <img
            src="/pwa/tunu-splash-logo-256.png?v=3"
            alt="TUNU"
            width={170}
            height={170}
            onError={() => setSplashLogoFailed(true)}
            style={{ display: "block", width: 170, height: "auto" }}
          />
        )}
      </main>
    );
  }

  return null;
}
