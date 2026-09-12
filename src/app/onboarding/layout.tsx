import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

export default async function OnboardingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const emailVerificationRequired = Boolean(
    env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim(),
  );

  if (emailVerificationRequired) {
    const authUser = await env.DB.prepare(
      'SELECT "emailVerified" AS email_verified FROM "user" WHERE id = ? LIMIT 1',
    )
      .bind(session.user.id)
      .first<{ email_verified: number | boolean | null }>();

    const emailVerified = authUser?.email_verified === 1 || authUser?.email_verified === true;
    if (!emailVerified) {
      redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
    }
  }

  return children;
}
