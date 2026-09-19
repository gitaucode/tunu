import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAccess, isAdminHostname } from "@/lib/admin";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function getAdminRequestContext() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") || "";

  if (!isAdminHostname(host)) {
    redirect("https://admin.jointunu.com");
  }

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, requestHeaders, env);

  return { env, access };
}

export async function getAdminQueueCount(db: D1Database) {
  const counts = await db.prepare(`
    SELECT status, COUNT(*) AS count
    FROM reports
    WHERE status IN ('open', 'reviewing')
    GROUP BY status
  `).all<{ status: string; count: number }>();

  return counts.results.reduce((total, row) => total + Number(row.count), 0);
}
