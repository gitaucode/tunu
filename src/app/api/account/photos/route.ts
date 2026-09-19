import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

export async function DELETE(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const photos = await env.DB.prepare(`
    SELECT r2_key, blurred_r2_key, thumbnail_r2_key
    FROM profile_photos WHERE user_id = ?
  `).bind(session.user.id).all<{
    r2_key: string;
    blurred_r2_key: string | null;
    thumbnail_r2_key: string | null;
  }>();

  const keys = photos.results.flatMap((photo) =>
    [photo.r2_key, photo.blurred_r2_key, photo.thumbnail_r2_key].filter((key): key is string => Boolean(key)),
  );

  try {
    await Promise.all(keys.map((key) => env.PROFILE_PHOTOS.delete(key)));
  } catch (error) {
    console.error("TUNU bulk photo deletion failed", error);
    return NextResponse.json({ error: "We could not delete all photo files. Please try again." }, { status: 500 });
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM profile_photos WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM photo_access WHERE owner_user_id = ?").bind(session.user.id),
    env.DB.prepare(`
      UPDATE profiles
      SET profile_completed_at = NULL, is_discoverable = 0, updated_at = ?
      WHERE user_id = ?
    `).bind(now, session.user.id),
  ]);

  return NextResponse.json({ ok: true, deleted: keys.length });
}
