import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import styles from "../onboarding.module.css";

export default async function OnboardingCompletePage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.top}>
          <div className={styles.eyebrow}>STEP 06 OF 06 · READY</div>
          <h1>You&apos;re ready to meet someone.</h1>
          <p>Your profile is set up. You can edit your photos, bio, interests and discovery preferences anytime.</p>
        </header>
        <section className={styles.card}>
          <div className={styles.progress} aria-label="Step 6 of 6">
            <span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span>
          </div>
          <div className={styles.complete}>
            <div className={styles.completeMark}>♥</div>
            <h2>Profile complete.</h2>
            <p>Start with Discover. Take your time, notice the details, and like someone when you genuinely want to know more.</p>
            <Link href="/app/discover" className={styles.completeButton}>Explore Violet</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
