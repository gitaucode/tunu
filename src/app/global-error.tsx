"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("TUNU global app failure", error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", background: "#fff8f3", color: "#33203a", fontFamily: "Arial, sans-serif" }}>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
          <section style={{ width: "min(100%, 380px)", textAlign: "center" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 28 }}>
              <img src="/pwa/tunu-splash-logo-256.png?v=2" alt="TUNU" width={96} height={96} style={{ display: "block", width: 96, height: "auto" }} />
            </div>
            <h1 style={{ margin: 0, fontSize: 27, lineHeight: 1.08, letterSpacing: -0.7 }}>TUNU needs another try.</h1>
            <p style={{ margin: "12px auto 24px", maxWidth: 310, color: "#6f626d", fontSize: 14, lineHeight: 1.55 }}>
              Something interrupted the app. Try again and we’ll continue from here.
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
      </body>
    </html>
  );
}
