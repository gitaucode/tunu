export default function HomePage() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 32 }}>
      <section style={{ maxWidth: 720 }}>
        <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: 1.2, marginBottom: 16 }}>VIOLET</div>
        <h1 style={{ fontSize: "clamp(48px, 8vw, 88px)", lineHeight: 0.95, margin: 0 }}>The real app is taking shape.</h1>
        <p style={{ color: "var(--muted)", fontSize: 18, lineHeight: 1.7, marginTop: 24 }}>
          The existing homepage prototype remains in the repository while we migrate Violet into the real Next.js application.
        </p>
        <a href="/app/discover" style={{ display: "inline-block", marginTop: 20, padding: "14px 20px", borderRadius: 999, background: "var(--ink)", color: "white", fontWeight: 700 }}>
          Open app shell
        </a>
      </section>
    </main>
  );
}
