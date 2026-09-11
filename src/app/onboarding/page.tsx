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
          <div className={styles.eyebrow}>SET UP YOUR PROFILE</div>
          <h1>A few things before you meet anyone.</h1>
          <p>We&apos;ll keep this quick. You can change most of it later from your profile and discovery settings.</p>
        </header>
        <section className={styles.card}>
          <ProfileForm initialName={session.user.name || ""} />
        </section>
      </div>
    </main>
  );
}
