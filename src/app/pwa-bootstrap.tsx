"use client";

import { Download, ExternalLink, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import SuccessIcon from "@/components/success-icon";
import styles from "./pwa-install.module.css";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISSED_KEY = "tunu:pwa-install-dismissed-at";
const INSTALLED_KEY = "tunu:pwa-installed";
const UPDATE_RELOAD_KEY = "tunu:pwa-update-reload";
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const UPDATE_CHECK_MS = 5 * 60 * 1000;
const CURRENT_BUILD_VERSION = process.env.NEXT_PUBLIC_TUNU_BUILD_VERSION || "dev";

function isAdminHost() {
  return typeof window !== "undefined" && window.location.hostname.toLowerCase() === "admin.jointunu.com";
}

function isStandalone() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || navigatorWithStandalone.standalone === true;
}

function isIOSDevice() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isMobileDevice() {
  return window.matchMedia("(max-width: 900px)").matches
    || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function wasRecentlyDismissed() {
  try {
    const dismissedAt = Number(window.localStorage.getItem(DISMISSED_KEY) || 0);
    return Boolean(dismissedAt && Date.now() - dismissedAt <= REMIND_AFTER_MS);
  } catch {
    return false;
  }
}

function markInstalled() {
  try {
    window.localStorage.setItem(INSTALLED_KEY, "1");
    window.localStorage.removeItem(DISMISSED_KEY);
  } catch {}
}

function clearInstalledFlag() {
  try { window.localStorage.removeItem(INSTALLED_KEY); } catch {}
}

function reloadForUpdate(version: string) {
  try {
    const previous = window.sessionStorage.getItem(UPDATE_RELOAD_KEY);
    if (previous === version) return;
    window.sessionStorage.setItem(UPDATE_RELOAD_KEY, version);
  } catch {}
  window.location.reload();
}

export default function PwaBootstrap() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIOS] = useState(false);
  const [showIOSSteps, setShowIOSSteps] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [installedSuccess, setInstalledSuccess] = useState(false);

  useEffect(() => {
    if (isAdminHost()) return;

    let registration: ServiceWorkerRegistration | null = null;
    let updateTimer: number | null = null;
    let checking = false;

    async function checkForNewBuild() {
      if (checking || !navigator.onLine) return;
      checking = true;
      try {
        const response = await fetch(`/api/version?t=${Date.now()}`, {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!response.ok) return;
        const data = await response.json().catch(() => null) as { version?: string } | null;
        const deployedVersion = String(data?.version || "");
        if (deployedVersion && deployedVersion !== CURRENT_BUILD_VERSION) {
          if (registration) await registration.update().catch(() => undefined);
          reloadForUpdate(deployedVersion);
        }
      } catch {
        // Network failures are handled by the app's offline fallback.
      } finally {
        checking = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void checkForNewBuild();
    }

    function handleControllerChange() {
      void checkForNewBuild();
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(async (nextRegistration) => {
          registration = nextRegistration;
          await nextRegistration.update().catch(() => undefined);
          void checkForNewBuild();
        })
        .catch(() => undefined);

      navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    } else {
      void checkForNewBuild();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", checkForNewBuild);
    window.addEventListener("online", checkForNewBuild);
    updateTimer = window.setInterval(() => void checkForNewBuild(), UPDATE_CHECK_MS);

    if (isStandalone()) {
      markInstalled();
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", checkForNewBuild);
      window.removeEventListener("online", checkForNewBuild);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      }
      if (updateTimer !== null) window.clearInterval(updateTimer);
    };
  }, []);

  useEffect(() => {
    if (isAdminHost()) return;
    if (isStandalone()) return;
    if (!isMobileDevice()) return;

    const iosDevice = isIOSDevice();
    setIOS(iosDevice);
    const canRemind = !wasRecentlyDismissed();
    let showTimer: number | null = null;

    function scheduleShow() {
      if (!canRemind || showTimer !== null) return;
      showTimer = window.setTimeout(() => setVisible(true), 1200);
    }

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      clearInstalledFlag();
      setInstalledSuccess(false);
      setInstallPrompt(event as InstallPromptEvent);
      setShowManualSteps(false);
      scheduleShow();
    }

    function handleInstalled() {
      markInstalled();
      void fetch("/api/analytics/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "pwa_installed" }),
        keepalive: true,
      }).catch(() => undefined);
      setInstallPrompt(null);
      setShowIOSSteps(false);
      setShowManualSteps(false);
      setInstalledSuccess(true);
      setVisible(true);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if (iosDevice) scheduleShow();

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
      if (showTimer !== null) window.clearTimeout(showTimer);
    };
  }, []);

  useEffect(() => {
    if (isAdminHost()) return;

    function handleInstallRequest() {
      if (isStandalone()) {
        markInstalled();
        return;
      }

      const iosDevice = isIOSDevice();
      setIOS(iosDevice);
      setInstalledSuccess(false);
      setVisible(true);

      if (iosDevice) {
        setShowIOSSteps(true);
        setShowManualSteps(false);
      } else if (!installPrompt) {
        setShowManualSteps(true);
      }
    }

    window.addEventListener("tunu:request-install", handleInstallRequest);
    return () => window.removeEventListener("tunu:request-install", handleInstallRequest);
  }, [installPrompt]);

  function dismiss() {
    if (!installedSuccess) {
      try { window.localStorage.setItem(DISMISSED_KEY, String(Date.now())); } catch {}
    }
    setVisible(false);
    setInstalledSuccess(false);
    setShowIOSSteps(false);
    setShowManualSteps(false);
  }

  function openTunu() {
    window.location.assign("/app/swipe");
  }

  async function install() {
    if (ios) {
      setShowIOSSteps(true);
      setShowManualSteps(false);
      return;
    }

    if (!installPrompt) {
      setShowManualSteps(true);
      return;
    }

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);

    if (choice.outcome === "accepted") {
      setShowManualSteps(false);
      try { window.localStorage.removeItem(DISMISSED_KEY); } catch {}
    } else {
      dismiss();
    }
  }

  if (!visible) return null;

  if (installedSuccess) {
    return (
      <aside className={`${styles.prompt} ${styles.successPrompt}`} aria-label="TUNU installed successfully" role="status">
        <button type="button" className={styles.close} onClick={dismiss} aria-label="Close installation success message">
          <X size={18} strokeWidth={2} />
        </button>
        <SuccessIcon className={styles.successIcon} />
        <div className={styles.successCopy}>
          <strong>TUNU installed successfully</strong>
          <span>Find TUNU in your phone&apos;s app menu and open it to get started.</span>
        </div>
        <button type="button" className={styles.openButton} onClick={openTunu}>
          <ExternalLink size={18} strokeWidth={2} />
          Open TUNU
        </button>
      </aside>
    );
  }

  const needsInstructions = ios || !installPrompt;

  return (
    <aside className={styles.prompt} aria-label="Install TUNU">
      <button type="button" className={styles.close} onClick={dismiss} aria-label="Dismiss install prompt">
        <X size={17} strokeWidth={2} />
      </button>
      <img className={styles.icon} src="/pwa/tunu-app-icon-192.png?v=1" alt="" />
      <div className={styles.copy}>
        <strong>Install TUNU</strong>
        <span>Open TUNU full-screen from your Home Screen.</span>
      </div>
      <button type="button" className={styles.install} onClick={() => void install()}>
        {needsInstructions ? <Share2 size={16} strokeWidth={2} /> : <Download size={16} strokeWidth={2} />}
        {needsInstructions ? "How" : "Install"}
      </button>
      {showIOSSteps ? (
        <div className={styles.iosSteps}>
          <strong>On iPhone or iPad</strong>
          <span>Tap the browser Share button, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</span>
        </div>
      ) : null}
      {showManualSteps ? (
        <div className={styles.iosSteps}>
          <strong>Install from your browser</strong>
          <span>Open the browser menu, then choose <b>Install app</b> or <b>Add to Home screen</b>.</span>
        </div>
      ) : null}
    </aside>
  );
}
