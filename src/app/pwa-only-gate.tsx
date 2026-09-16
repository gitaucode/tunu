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

  // Android/Chrome owns the installed PWA splash. Do not render a second
  // application splash behind it. Once the standalone check resolves, enter
  // the app directly.
  if (process.env.NODE_ENV !== "production" || !protectedPath || allowed === true) return children;

  return null;
}
