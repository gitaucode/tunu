"use client";

import { useEffect, useState } from "react";
import styles from "./settings.module.css";

type Preferences = {
  matches: boolean;
  messages: boolean;
  likes: boolean;
  introductions: boolean;
  emailActivity: boolean;
};

function decodeApplicationServerKey(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export default function NotificationSettings({ initial, vapidPublicKey }: { initial: Preferences; vapidPublicKey: string }) {
  const [preferences, setPreferences] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [checkingPush, setCheckingPush] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (!cancelled) setCheckingPush(false);
        return;
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration("/sw.js") || await navigator.serviceWorker.getRegistration();
        const subscription = registration ? await registration.pushManager.getSubscription() : null;
        if (!cancelled) setPushEnabled(Boolean(subscription));
      } catch {}
      if (!cancelled) setCheckingPush(false);
    }
    void check();
    return () => { cancelled = true; };
  }, []);

  async function save(next: Preferences) {
    if (saving) return;
    const previous = preferences;
    setPreferences(next);
    setSaving(true);
    setError("");
    setNotice("");
    const response = await fetch("/api/notifications/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setSaving(false);
    if (!response.ok) {
      setPreferences(previous);
      setError(data.error || "Could not save notification preferences.");
    } else {
      setNotice("Notification preferences saved.");
    }
  }

  async function enablePush() {
    if (saving) return;
    setError("");
    setNotice("");
    if (!vapidPublicKey) {
      setError("Browser notifications are not configured on this deployment yet.");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setError("This browser does not support push notifications.");
      return;
    }

    setSaving(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Notifications are blocked in your browser settings.");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(vapidPublicKey),
      });
      const response = await fetch("/api/notifications/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not enable browser notifications.");
      setPushEnabled(true);
      setNotice("Browser notifications are on for this device.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not enable browser notifications.");
    } finally {
      setSaving(false);
      setCheckingPush(false);
    }
  }

  async function disablePush() {
    if (saving || !("serviceWorker" in navigator)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js") || await navigator.serviceWorker.getRegistration();
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      if (subscription) {
        await fetch("/api/notifications/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
      setNotice("Browser notifications are off on this device.");
    } catch {
      setError("Could not turn off browser notifications.");
    } finally {
      setSaving(false);
    }
  }

  const rows: Array<{ key: "matches" | "messages" | "likes" | "introductions"; title: string; copy: string }> = [
    { key: "matches", title: "New matches", copy: "When mutual interest turns into a match." },
    { key: "messages", title: "Messages", copy: "When a match sends you a new message." },
    { key: "likes", title: "Likes you", copy: "When someone likes you before you match." },
    { key: "introductions", title: "Introductions", copy: "When someone sends a pre-match introduction." },
  ];

  return (
    <div className={styles.notificationSettings}>
      <div className={styles.pushControl}>
        <span><strong>Browser notifications</strong><small>Private by default. TUNU only says you have new activity.</small></span>
        <button type="button" onClick={() => void (pushEnabled ? disablePush() : enablePush())} disabled={saving || checkingPush}>
          {checkingPush ? "Checking…" : pushEnabled ? "Turn off" : "Turn on"}
        </button>
      </div>

      <div className={styles.pushControl}>
        <span><strong>Email activity alerts</strong><small>Optional emails for matches, messages, likes and introductions. Message emails are throttled to avoid inbox noise.</small></span>
        <button
          type="button"
          role="switch"
          aria-checked={preferences.emailActivity}
          className={preferences.emailActivity ? styles.switchOn : styles.switchOff}
          onClick={() => void save({ ...preferences, emailActivity: !preferences.emailActivity })}
          disabled={saving}
        ><span /></button>
      </div>

      <div className={styles.notificationRows}>
        {rows.map((row) => (
          <div key={row.key}>
            <span><strong>{row.title}</strong><small>{row.copy}</small></span>
            <button
              type="button"
              role="switch"
              aria-checked={preferences[row.key]}
              className={preferences[row.key] ? styles.switchOn : styles.switchOff}
              onClick={() => void save({ ...preferences, [row.key]: !preferences[row.key] })}
              disabled={saving}
            ><span /></button>
          </div>
        ))}
      </div>

      {notice ? <p className={styles.formSuccess}>{notice}</p> : null}
      {error ? <p className={styles.formError}>{error}</p> : null}
    </div>
  );
}
