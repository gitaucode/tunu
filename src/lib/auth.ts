import { betterAuth } from "better-auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";

type RuntimeContext = {
  env: CloudflareEnv;
  ctx?: {
    waitUntil?: (promise: Promise<unknown>) => void;
  };
};

export async function getAuth() {
  const runtime = await getCloudflareContext({ async: true }) as unknown as RuntimeContext;
  const env = runtime.env;
  const resendApiKey = env.RESEND_API_KEY?.trim();
  const tunuEmailFrom = env.TUNU_EMAIL_FROM?.trim();
  const emailDeliveryEnabled = Boolean(resendApiKey && tunuEmailFrom);

  function deliverEmail(promise: Promise<void>) {
    const task = promise.catch((error) => {
      console.error("TUNU auth email failed", error);
    });
    if (runtime.ctx?.waitUntil) runtime.ctx.waitUntil(task);
    else void task;
  }

  return betterAuth({
    appName: "TUNU",
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    emailVerification: emailDeliveryEnabled ? {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        deliverEmail(sendTunuEmail({
          apiKey: resendApiKey!,
          from: tunuEmailFrom!,
          to: user.email,
          subject: "Verify your TUNU email",
          preheader: "Confirm your email to finish setting up TUNU.",
          title: "One quick check, then you’re in.",
          body: "Confirm this email address to finish creating your TUNU account. This verification link expires in one hour.",
          actionLabel: "Verify email",
          actionUrl: url,
        }));
      },
    } : undefined,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: emailDeliveryEnabled,
      autoSignIn: !emailDeliveryEnabled,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      ...(emailDeliveryEnabled ? {
        sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
          deliverEmail(sendTunuEmail({
            apiKey: resendApiKey!,
            from: tunuEmailFrom!,
            to: user.email,
            subject: "Reset your TUNU password",
            preheader: "Use this secure link to choose a new TUNU password.",
            title: "Reset your password.",
            body: "We received a request to reset your TUNU password. Use the secure link below within one hour. Resetting your password signs out your other sessions.",
            actionLabel: "Choose a new password",
            actionUrl: url,
          }));
        },
      } : {}),
    },
    advanced: {
      database: {
        generateId: "uuid",
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await env.DB.prepare(
              "INSERT OR IGNORE INTO users (id, email) VALUES (?, ?)",
            )
              .bind(user.id, user.email)
              .run();
          },
        },
      },
    },
  });
}
