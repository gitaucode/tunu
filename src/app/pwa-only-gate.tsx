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

function TunuStartupLockup() {
  return (
    <div
      aria-hidden="true"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
      }}
    >
      <span
        style={{
          position: "relative",
          width: 68,
          height: 68,
          flex: "0 0 68px",
          display: "grid",
          placeItems: "center",
          overflow: "hidden",
          borderRadius: 15,
          background: "#f7f3eb",
          color: "#382333",
          fontFamily: "Georgia, 'Times New Roman', serif",
          fontSize: 61,
          lineHeight: 1,
        }}
      >
        <span style={{ transform: "translateY(5px)" }}>t</span>
        <span
          style={{
            position: "absolute",
            top: 10,
            right: 9,
            width: 12,
            height: 12,
            borderRadius: "50%",
            background: "#e77660",
          }}
        />
      </span>
      <span
        style={{
          color: "#33203a",
          fontFamily: "Arial, Helvetica, sans-serif",
          fontSize: 44,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -2.6,
        }}
      >
        tunu
      </span>
    </div>
  );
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

    if (process.env.NODE_ENV !== "production") {
      setAllowed(true);
      return;
    }

    if (isStandalonePwa()) {
      // Android/Chrome owns the native PWA splash. Keep one short branded frame
      // after it so we can show the full TUNU lockup without changing the
      // launcher icon. The lockup is rendered entirely in HTML/CSS so startup
      // never depends on a network or service-worker image response.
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
          padding: 24,
          background: "#ffffff",
        }}
      >
        <TunuStartupLockup />
      </main>
    );
  }

  return null;
}
