import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import styles from "./shell.module.css";

const nav = [
  ["Discover", "/app/discover"],
  ["Likes", "/app/likes"],
  ["Matches", "/app/matches"],
  ["Messages", "/app/messages"],
  ["Profile", "/app/profile"],
] as const;

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare("SELECT profile_completed_at FROM profiles WHERE user_id = ?")
    .bind(session.user.id)
    .first<{ profile_completed_at: number | null }>();

  if (!profile?.profile_completed_at) redirect("/onboarding");

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/" className={styles.logo}>violet<span>✳</span></Link>
        <nav>{nav.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
        <div className={styles.sidebarNote}>Women only · 18+</div>
      </aside>
      <div className={styles.main}>{children}</div>
      <nav className={styles.mobileNav} aria-label="App navigation">
        {nav.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
      </nav>
    </div>
  );
}
