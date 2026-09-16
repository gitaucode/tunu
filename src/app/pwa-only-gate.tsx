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
  const [clientAllowed, setClientAllowed] = useState(false);

  useEffect(() => {
    if (!protectedPath || process.env.NODE_ENV !== "production") {
      setClientAllowed(true);
      return;
    }

    if (isStandalonePwa()) {
      setClientAllowed(true);
      return;
    }

    window.location.replace(`${MARKETING_URL}/?install=1`);
  }, [protectedPath]);

  if (process.env.NODE_ENV !== "production" || !protectedPath) return children;

  // CSS reveals this wrapper at first paint in standalone/fullscreen display
  // mode, before React hydrates. clientAllowed is a compatibility fallback for
  // installed browsers that expose navigator.standalone instead of the media
  // query. Regular browser visits stay hidden while they redirect to install.
  return (
    <div className={`tunu-pwa-only-content${clientAllowed ? " tunu-pwa-only-content-client" : ""}`}>
      {children}
    </div>
  );
}
