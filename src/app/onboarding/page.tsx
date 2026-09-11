import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import ProfileForm from "./profile-form";
import styles from "./onboarding.module.css";

export default async function OnboardingPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.top}>
          <div className={styles.eyebrow}>PROFILE SETUP · STEP 1 OF 2</div>
          <h1>Make Violet feel like you.</h1>
          <p>Tell us enough to make discovery useful. Your exact location is never shown to other members.</p>
        </header>
        <section className={styles.card}>
          <div className={styles.progress}><span className={styles.active}></span><span></span></div>
          <ProfileForm initialName={session.user.name || ""} />
        </section>
      </div>
    </main>
  );
}
