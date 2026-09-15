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
  const profile = await env.DB.prepare("SELECT user_id FROM profiles WHERE user_id = ? LIMIT 1")
    .bind(session.user.id)
    .first();
  if (!profile) redirect("/onboarding");

  return (
    <main className={styles.photoPage}>
      <div className={styles.photoWrap}>
        <PhotoForm />
      </div>
    </main>
  );
}
