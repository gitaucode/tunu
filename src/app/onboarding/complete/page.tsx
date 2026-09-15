import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import styles from "../onboarding.module.css";

export default async function OnboardingCompletePage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare(
    "SELECT profile_completed_at FROM profiles WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ profile_completed_at: number | null }>();
  if (!profile?.profile_completed_at) redirect("/onboarding");

  return (
    <main className={styles.onboardingPage}>
      <div className={styles.flowShell}>
        <div className={styles.flowTopbar}>
          <div className={styles.topSpacer} />
          <div className={styles.progressTrack} aria-label="Onboarding complete"><span style={{ width: "100%" }} /></div>
          <div className={styles.topSpacer} />
        </div>

        <div className={styles.flowBody}>
          <section className={styles.stepScreen}>
            <div className={styles.completeMark}>✳</div>
            <h1>Your TUNU is ready.</h1>
            <p className={styles.lead}>Your profile is live. Start swiping through women who fit what you&apos;re looking for, and take it at your own pace.</p>
            <div className={styles.tipCard}>You can change your photos, bio, interests and discovery preferences anytime from your profile.</div>
          </section>
        </div>

        <div className={styles.bottomBar}>
          <Link href="/app/swipe" className={styles.nextButton}>Start swiping</Link>
        </div>
      </div>
    </main>
  );
}
