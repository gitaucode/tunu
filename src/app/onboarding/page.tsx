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
    <main className={styles.onboardingPage}>
      <ProfileForm initialName={session.user.name || ""} />
    </main>
  );
}
