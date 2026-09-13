"use client";

import { useEffect } from "react";

export default function NotificationReadMarker({ hasUnread }: { hasUnread: boolean }) {
  useEffect(() => {
    if (!hasUnread) return;
    void fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).then((response) => {
      if (response.ok) window.dispatchEvent(new Event("tunu:notifications-read"));
    });
  }, [hasUnread]);

  return null;
}
