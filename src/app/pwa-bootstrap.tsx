"use client";

import { Download, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./pwa-install.module.css";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISSED_KEY = "tunu:pwa-install-dismissed-at";
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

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

export default function PwaBootstrap() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIOS] = useState(false);
  const [showIOSSteps, setShowIOSSteps] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }

    if (isStandalone() || !isMobileDevice()) return;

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
      setInstallPrompt(event as InstallPromptEvent);
      scheduleShow();
    }

    function handleInstalled() {
      setVisible(false);
      setInstallPrompt(null);
      try { window.localStorage.removeItem(DISMISSED_KEY); } catch {}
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

  function dismiss() {
    try { window.localStorage.setItem(DISMISSED_KEY, String(Date.now())); } catch {}
    setVisible(false);
    setShowIOSSteps(false);
  }

  async function install() {
    if (ios) {
      setShowIOSSteps(true);
      return;
    }
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === "accepted") {
      setVisible(false);
      try { window.localStorage.removeItem(DISMISSED_KEY); } catch {}
    } else {
      dismiss();
    }
  }

  if (!visible || (!ios && !installPrompt)) return null;

  return (
    <aside className={styles.prompt} aria-label="Install TUNU">
      <button type="button" className={styles.close} onClick={dismiss} aria-label="Dismiss install prompt">
        <X size={17} strokeWidth={2} />
      </button>
      <img className={styles.icon} src="/pwa/tunu-192.png" alt="" />
      <div className={styles.copy}>
        <strong>Install TUNU</strong>
        <span>Open TUNU full-screen from your Home Screen.</span>
      </div>
      <button type="button" className={styles.install} onClick={() => void install()}>
        {ios ? <Share2 size={16} strokeWidth={2} /> : <Download size={16} strokeWidth={2} />}
        {ios ? "How" : "Install"}
      </button>
      {showIOSSteps ? (
        <div className={styles.iosSteps}>
          <strong>On iPhone or iPad</strong>
          <span>Tap the browser Share button, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</span>
        </div>
      ) : null}
    </aside>
  );
}
