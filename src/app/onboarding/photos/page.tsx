import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import PhotoForm from "./photo-form";
import styles from "../onboarding.module.css";

export default async function OnboardingPhotosPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.top}>
          <div className={styles.eyebrow}>PROFILE SETUP · STEP 2 OF 2</div>
          <h1>Add one real photo.</h1>
          <p>Your photo can be public, revealed only after a mutual match, or kept private until you approve access.</p>
        </header>
        <section className={styles.card}>
          <div className={styles.progress}><span></span><span className={styles.active}></span></div>
          <PhotoForm />
        </section>
      </div>
    </main>
  );
}
