import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import OnboardingAccountSwitch from "./account-switch";
import styles from "./onboarding.module.css";

const RESTRICTED_STATUSES = new Set(["suspended", "banned", "deleted"]);

export default async function OnboardingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const emailVerificationRequired = Boolean(
    env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim(),
  );

  const [account, authUser, profile] = await Promise.all([
    env.DB.prepare("SELECT status FROM users WHERE id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ status: string }>(),
    emailVerificationRequired
      ? env.DB.prepare('SELECT "emailVerified" AS email_verified FROM "user" WHERE id = ? LIMIT 1')
          .bind(session.user.id)
          .first<{ email_verified: number | boolean | null }>()
      : Promise.resolve(null),
    env.DB.prepare("SELECT profile_completed_at FROM profiles WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ profile_completed_at: number | null }>(),
  ]);

  if (account?.status && RESTRICTED_STATUSES.has(account.status)) {
    redirect("/account-restricted");
  }

  if (emailVerificationRequired) {
    const emailVerified = authUser?.email_verified === 1 || authUser?.email_verified === true;
    if (!emailVerified) {
      redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
    }
  }

  if (profile?.profile_completed_at) {
    redirect("/app/swipe");
  }

  return (
    <div className={styles.onboardingShell}>
      <OnboardingAccountSwitch />
      {children}
    </div>
  );
}
