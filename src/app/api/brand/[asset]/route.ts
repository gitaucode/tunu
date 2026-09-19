import { NextResponse } from "next/server";
import { getBrandSettings } from "@/lib/brand-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ asset: string }> },
) {
  const { asset } = await params;
  if (asset !== "mark" && asset !== "wordmark") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const env = await getCloudflareEnv();
  const settings = await getBrandSettings(env.DB);
  const key = asset === "mark" ? settings.markKey : settings.wordmarkKey;
  const fallback = asset === "mark"
    ? "/pwa/tunu-mark.svg?v=2"
    : "/brand/tunu-lockup-horizontal.svg?v=1";

  if (!key) return NextResponse.redirect(new URL(fallback, request.url));

  const object = await env.PROFILE_PHOTOS.get(key);
  if (!object) return NextResponse.redirect(new URL(fallback, request.url));

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "no-store");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);

  return new Response(object.body, { headers });
}
