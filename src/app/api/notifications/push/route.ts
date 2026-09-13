import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

type PushSubscriptionBody = {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
};

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as PushSubscriptionBody;
  const endpoint = String(body.endpoint || "").trim();
  const p256dh = String(body.keys?.p256dh || "").trim();
  const authKey = String(body.keys?.auth || "").trim();
  if (!endpoint.startsWith("https://") || !p256dh || !authKey || endpoint.length > 2048) {
    return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const now = Math.floor(Date.now() / 1000);
  try {
    await env.DB.prepare(`
      INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        updated_at = excluded.updated_at
    `).bind(crypto.randomUUID(), session.user.id, endpoint, p256dh, authKey, now, now).run();
  } catch {
    return NextResponse.json({ error: "Push notifications are not ready on this deployment yet." }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as { endpoint?: string };
  const endpoint = String(body.endpoint || "").trim();
  if (!endpoint) return NextResponse.json({ error: "Missing endpoint." }, { status: 400 });

  const env = await getCloudflareEnv();
  try {
    await env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .bind(session.user.id, endpoint)
      .run();
  } catch {
    return NextResponse.json({ error: "Push notifications are not ready on this deployment yet." }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
