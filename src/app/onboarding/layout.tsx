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

  if (emailVerificationRequired && !session.user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}&sent=1`);
  }

  return children;
}
