import { betterAuth } from "better-auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function getAuth() {
  const env = await getCloudflareEnv();

  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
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
