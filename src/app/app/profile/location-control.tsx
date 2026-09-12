"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./location-control.module.css";

export default function LocationControl({ hasLocation }: { hasLocation: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  function updateLocation() {
    if (loading) return;
    if (!navigator.geolocation) {
      setStatus("Location sharing is not available in this browser.");
      return;
    }

    setLoading(true);
    setStatus("");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const response = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
        });
        const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
        setLoading(false);
        if (!response.ok) {
          setStatus(data.error || "Could not update your distance location.");
          return;
        }
        setStatus("Updated");
        router.refresh();
      },
      () => {
        setLoading(false);
        setStatus("Location was not shared.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  return (
    <div className={styles.control}>
      <button type="button" onClick={updateLocation} disabled={loading}>{loading ? "Locating…" : hasLocation ? "Update" : "Add location"}</button>
      {status ? <span>{status}</span> : null}
    </div>
  );
}
