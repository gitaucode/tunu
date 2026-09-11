import { betterAuth } from "better-auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export function getAuth() {
  const { env } = getCloudflareContext();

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
