import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { expo } from "@better-auth/expo";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";
import { checkPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";

type RuntimeContext = {
  env: CloudflareEnv;
  ctx?: {
    waitUntil?: (promise: Promise<unknown>) => void;
  };
};

const PASSWORD_PATHS = new Set(["/sign-up/email", "/reset-password", "/change-password", "/set-password"]);
const RESTRICTED_ACCOUNT_STATUSES = new Set(["suspended", "banned", "deleted"]);
const LEGACY_APP_URL = "https://app.jointunu.com";

function normalizeUrl(value: string) {
  return value.replace(/\/+$/, "");
}

// One auth instance per Worker environment. Building betterAuth sets up its
// database adapter, plugins and every endpoint, which is too slow to repeat on
// each request. Nothing request-specific is captured: background work looks up
// the current request's context when it runs.
const authInstances = new WeakMap<object, ReturnType<typeof createAuth>>();

export async function getAuth() {
  const runtime = await getCloudflareContext({ async: true }) as unknown as RuntimeContext;
  let auth = authInstances.get(runtime.env);
  if (!auth) {
    auth = createAuth(runtime.env);
    authInstances.set(runtime.env, auth);
  }
  return auth;
}

function createAuth(env: CloudflareEnv) {
  const resendApiKey = env.RESEND_API_KEY?.trim();
  const tunuEmailFrom = env.TUNU_EMAIL_FROM?.trim();
  const emailDeliveryEnabled = Boolean(resendApiKey && tunuEmailFrom);
  const googleClientId = env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const googleEnabled = Boolean(googleClientId && googleClientSecret);
  const isProduction = process.env.NODE_ENV === "production";

  const appUrl = normalizeUrl(env.APP_URL?.trim() || "https://jointunu.com");
  const marketingUrl = normalizeUrl(env.MARKETING_URL?.trim() || "https://jointunu.com");
  const configuredAuthUrl = env.BETTER_AUTH_URL?.trim();
  const authBaseUrl = normalizeUrl(configuredAuthUrl || appUrl);

  function runInBackground(promise: Promise<void>) {
    const task = promise.catch((error) => {
      console.error("TUNU auth email failed", error);
    });
    // Keep the current request alive until the email is sent.
    void getCloudflareContext({ async: true })
      .then((current) => {
        const waitUntil = (current as unknown as RuntimeContext).ctx?.waitUntil;
        if (waitUntil) waitUntil.call((current as unknown as RuntimeContext).ctx, task);
      })
      .catch(() => { /* No request context: the task still runs. */ });
  }

  return betterAuth({
    appName: "TUNU",
    baseURL: authBaseUrl,
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [
      appUrl,
      marketingUrl,
      LEGACY_APP_URL,
      "https://www.jointunu.com",
      "https://*.stephen-gitau.workers.dev",
      "tunu://",
      "tunu://*",
      ...(isProduction ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"]),
    ],
    plugins: [expo()],
    socialProviders: {
      ...(googleEnabled ? {
        google: {
          clientId: googleClientId!,
          clientSecret: googleClientSecret!,
          disableImplicitSignUp: true,
          prompt: "select_account" as const,
        },
      } : {}),
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
        strategy: "compact",
      },
    },
    rateLimit: {
      enabled: isProduction,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-up/email": { window: 300, max: 5 },
        "/sign-in/social": { window: 60, max: 12 },
        "/request-password-reset": { window: 300, max: 5 },
        "/send-verification-email": { window: 300, max: 5 },
        "/reset-password": { window: 300, max: 8 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!PASSWORD_PATHS.has(ctx.path)) return;
        const candidate = ctx.path === "/sign-up/email"
          ? ctx.body?.password
          : ctx.body?.newPassword;
        if (typeof candidate !== "string") return;
        const result = checkPassword(candidate);
        if (!result.valid) {
          throw new APIError("BAD_REQUEST", {
            message: result.message || "Choose a stronger password.",
          });
        }
      }),
    },
    emailVerification: emailDeliveryEnabled ? {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        runInBackground(sendTunuEmail({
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
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      requireEmailVerification: emailDeliveryEnabled,
      autoSignIn: !emailDeliveryEnabled,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      ...(emailDeliveryEnabled ? {
        sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
          runInBackground(sendTunuEmail({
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
      useSecureCookies: isProduction,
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
      session: {
        create: {
          before: async (session) => {
            const account = await env.DB.prepare("SELECT status FROM users WHERE id = ? LIMIT 1")
              .bind(session.userId)
              .first<{ status: string }>();
            if (account?.status && RESTRICTED_ACCOUNT_STATUSES.has(account.status)) {
              throw new APIError("BAD_REQUEST", { message: "This account is unavailable." });
            }
            return { data: session };
          },
        },
      },
    },
  });
}
