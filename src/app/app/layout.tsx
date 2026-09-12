import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import AppNav from "./app-nav";
import styles from "./shell.module.css";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare(`
    SELECT p.display_name, p.profile_completed_at, pp.id AS photo_id
    FROM profiles p
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE p.user_id = ?
    LIMIT 1
  `)
    .bind(session.user.id)
    .first<{ display_name: string; profile_completed_at: number | null; photo_id: string | null }>();

  if (!profile?.profile_completed_at) redirect("/onboarding");

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/" className={styles.logo}>violet<span>✳</span></Link>
        <AppNav displayName={profile.display_name || session.user.name || "Violet member"} photoId={profile.photo_id} />
      </aside>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
