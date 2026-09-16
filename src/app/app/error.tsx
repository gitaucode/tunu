"use client";

import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("TUNU app screen failed", error);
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
      <section style={{ width: "min(100%, 380px)", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 28 }}>
          <img src="/pwa/tunu-splash-logo-256.png?v=2" alt="TUNU" width={96} height={96} style={{ display: "block", width: 96, height: "auto" }} />
        </div>
        <h1 style={{ margin: 0, fontSize: 27, lineHeight: 1.08, letterSpacing: -0.7 }}>Something interrupted TUNU.</h1>
        <p style={{ margin: "12px auto 24px", maxWidth: 310, color: "#6f626d", fontSize: 14, lineHeight: 1.55 }}>
          Try again and we’ll pick up where you left off.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            minHeight: 48,
            padding: "0 24px",
            border: 0,
            borderRadius: 999,
            background: "#33203a",
            color: "#fff",
            fontSize: 14,
            fontWeight: 800,
          }}
        >
          Try again
        </button>
      </section>
    </main>
  );
}
