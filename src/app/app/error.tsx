"use client";

import { useEffect, useState } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    console.error("TUNU app screen failed", error);
    setOffline(!navigator.onLine);
    const sync = () => setOffline(!navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [error]);

  return (
    <main
      role="alert"
      style={{
        minHeight: "calc(100dvh - 120px)",
        display: "grid",
        placeItems: "center",
        padding: 24,
        color: "#33203a",
      }}
    >
      <section style={{ width: "min(100%, 390px)", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <div style={{ width: 82, height: 82, borderRadius: "50%", display: "grid", placeItems: "center", background: offline ? "#f1e6f6" : "#f7e5df", fontSize: 34 }} aria-hidden="true">
            {offline ? "↻" : "!"}
          </div>
        </div>
        <h1 style={{ margin: 0, fontSize: 29, lineHeight: 1.08, letterSpacing: -0.8 }}>
          {offline ? "You’re offline." : "Something interrupted TUNU."}
        </h1>
        <p style={{ margin: "13px auto 25px", maxWidth: 320, color: "#6f626d", fontSize: 14, lineHeight: 1.6 }}>
          {offline
            ? "TUNU can’t connect right now. Check your internet connection, then try again."
            : "Try again and we’ll pick up where you left off."}
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            width: "100%",
            minHeight: 52,
            padding: "0 24px",
            border: 0,
            borderRadius: 999,
            background: "#33203a",
            color: "#fff",
            fontSize: 14,
            fontWeight: 900,
          }}
        >
          Try again
        </button>
      </section>
    </main>
  );
}
