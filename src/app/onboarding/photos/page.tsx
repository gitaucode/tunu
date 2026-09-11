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
          <div className={styles.eyebrow}>STEP 05 OF 06 · PHOTOS</div>
          <h1>Show enough to feel real.</h1>
          <p>Add your main photo and choose how visible it should be. Privacy stays in your hands.</p>
        </header>
        <section className={styles.card}>
          <div className={styles.progress} aria-label="Step 5 of 6">
            <span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span className={styles.active}></span><span></span>
          </div>
          <PhotoForm />
        </section>
      </div>
    </main>
  );
}
