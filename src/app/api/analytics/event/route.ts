import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const body = await request.json().catch(() => ({})) as { event?: string };
  if (body.event !== "pwa_installed") {
    return NextResponse.json({ error: "Unsupported analytics event." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);

  await tryTrackEvent(env, {
    userId: session?.user.id || null,
    name: "pwa_installed",
  });

  return NextResponse.json({ ok: true });
}
