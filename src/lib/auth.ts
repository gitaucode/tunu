import { betterAuth } from "better-auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { sendVioletEmail } from "@/lib/email";

type RuntimeContext = {
  env: CloudflareEnv;
  ctx?: {
    waitUntil?: (promise: Promise<unknown>) => void;
  };
};

export async function getAuth() {
  const runtime = await getCloudflareContext({ async: true }) as unknown as RuntimeContext;
  const env = runtime.env;

  function deliverEmail(promise: Promise<void>) {
    const task = promise.catch((error) => {
      console.error("Violet auth email failed", error);
    });
    if (runtime.ctx?.waitUntil) runtime.ctx.waitUntil(task);
    else void task;
  }

  return betterAuth({
    appName: "Violet",
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        deliverEmail(sendVioletEmail({
          apiKey: env.RESEND_API_KEY,
          from: env.VIOLET_EMAIL_FROM,
          to: user.email,
          subject: "Verify your Violet email",
          preheader: "Confirm your email to finish setting up Violet.",
          title: "One quick check, then you’re in.",
          body: "Confirm this email address to finish creating your Violet account. This verification link expires in one hour.",
          actionLabel: "Verify email",
          actionUrl: url,
        }));
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        deliverEmail(sendVioletEmail({
          apiKey: env.RESEND_API_KEY,
          from: env.VIOLET_EMAIL_FROM,
          to: user.email,
          subject: "Reset your Violet password",
          preheader: "Use this secure link to choose a new Violet password.",
          title: "Reset your password.",
          body: "We received a request to reset your Violet password. Use the secure link below within one hour. Resetting your password signs out your other sessions.",
          actionLabel: "Choose a new password",
          actionUrl: url,
        }));
      },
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
