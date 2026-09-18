import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import styles from "../../auth.module.css";

export default async function VerifyEmailSuccessPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const authUser = await env.DB.prepare(
    `SELECT "emailVerified" AS email_verified
     FROM "user"
     WHERE id = ?
     LIMIT 1`,
  ).bind(session.user.id).first<{ email_verified: number | boolean }>();

  const verified = authUser?.email_verified === true || Number(authUser?.email_verified) === 1;

  if (!verified) {
    redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.authHeader}>
          <Link href="/onboarding" className={styles.logo} aria-label="TUNU">
            <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" width={136} height={34} style={{ display: "block", width: 136, height: "auto" }} />
          </Link>
        </header>

        <section className={styles.card}>
          <div className={styles.authIcon}>
            <CheckCircle2 size={28} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
          </div>
          <p className={styles.eyebrow}>EMAIL VERIFIED</p>
          <h1>You&apos;re in.</h1>
          <p className={styles.intro}>
            Your email has been confirmed. Now let&apos;s build the profile that people on TUNU will actually get to know.
          </p>

          <div className={styles.authActions}>
            <Link href="/onboarding" className={styles.primaryButton}>Continue to your profile</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
