import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

export default async function OnboardingPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#fff8ef" }}>
      <section style={{ width: "min(100%, 720px)", background: "white", border: "1px solid rgba(46,32,48,.08)", borderRadius: 28, padding: 30, boxShadow: "0 24px 70px rgba(46,32,48,.08)" }}>
        <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 1.2, color: "var(--coral)" }}>PROFILE SETUP</div>
        <h1 style={{ fontSize: "clamp(38px, 7vw, 62px)", lineHeight: 1, letterSpacing: -2.3, margin: "10px 0 14px" }}>Your profile, at your pace.</h1>
        <p style={{ color: "var(--muted)", lineHeight: 1.7, maxWidth: 600 }}>
          Next we will collect your age, location, dating preferences, bio, interests and at least one real photo. You will choose whether that photo is public, revealed after a mutual match, or shared only with women you approve.
        </p>
        <a href="/app/discover" style={{ display: "inline-block", marginTop: 20, borderRadius: 999, padding: "13px 18px", background: "var(--ink)", color: "white", fontWeight: 800 }}>
          Continue to Violet
        </a>
      </section>
    </main>
  );
}
