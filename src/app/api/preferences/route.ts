import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const body = await request.json().catch(() => ({})) as {
    minAge?: number;
    maxAge?: number;
    maxDistanceKm?: number;
    showPrivatePhotoProfiles?: boolean;
  };

  const minAge = Number(body.minAge ?? 21);
  const maxAge = Number(body.maxAge ?? 45);
  const maxDistanceKm = Number(body.maxDistanceKm ?? 50);
  const showPrivatePhotoProfiles = body.showPrivatePhotoProfiles !== false;

  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
    return NextResponse.json({ error: "Choose a valid age range." }, { status: 400 });
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 1 || maxDistanceKm > 500) {
    return NextResponse.json({ error: "Distance must be between 1 and 500 km." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(`
    INSERT INTO dating_preferences (user_id, min_age, max_age, max_distance_km, show_private_photo_profiles, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      min_age = excluded.min_age,
      max_age = excluded.max_age,
      max_distance_km = excluded.max_distance_km,
      show_private_photo_profiles = excluded.show_private_photo_profiles,
      updated_at = excluded.updated_at
  `).bind(session.user.id, minAge, maxAge, maxDistanceKm, showPrivatePhotoProfiles ? 1 : 0, now).run();

  return NextResponse.json({ ok: true });
}
