import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import PhotoForm from "./photo-form";
import styles from "../onboarding.module.css";

export default async function OnboardingPhotosPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare(`
    SELECT p.user_id,
      (SELECT COUNT(*) FROM profile_photos pp WHERE pp.user_id = p.user_id) AS photo_count
    FROM profiles p WHERE p.user_id = ? LIMIT 1
  `)
    .bind(session.user.id)
    .first<{ user_id: string; photo_count: number }>();
  if (!profile) redirect("/onboarding");
  if (Number(profile.photo_count || 0) >= 2) redirect("/onboarding?continue=1");

  return (
    <main className={styles.photoPage}>
      <div className={styles.photoWrap}>
        <PhotoForm />
      </div>
    </main>
  );
}
