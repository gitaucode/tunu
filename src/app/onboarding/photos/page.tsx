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
    <main className={styles.photoPage}>
      <div className={styles.photoWrap}>
        <PhotoForm />
      </div>
    </main>
  );
}
