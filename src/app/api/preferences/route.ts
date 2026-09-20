import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

const ALLOWED_INTENTIONS = new Set([
  "long_term", "long_open_short", "dating", "short_open_long", "casual", "friendship", "figuring_out",
]);
const ALLOWED_INTERESTS = new Set([
  "coffee", "books", "travel", "photography", "music", "movies", "art", "food",
  "fitness", "hiking", "beach", "gaming", "pets", "nightlife", "quiet_nights",
]);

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
    plusIntention?: string | null;
    plusInterestId?: string | null;
    plusVerifiedOnly?: boolean;
    plusNewMembersOnly?: boolean;
    plusCompleteProfilesOnly?: boolean;
  };

  const minAge = Number(body.minAge ?? 21);
  const maxAge = Number(body.maxAge ?? 45);
  const maxDistanceKm = Number(body.maxDistanceKm ?? 50);
  const showPrivatePhotoProfiles = body.showPrivatePhotoProfiles !== false;
  const plusIntention = String(body.plusIntention || "").trim() || null;
  const plusInterestId = String(body.plusInterestId || "").trim() || null;
  const plusVerifiedOnly = body.plusVerifiedOnly === true;
  const plusNewMembersOnly = body.plusNewMembersOnly === true;
  const plusCompleteProfilesOnly = body.plusCompleteProfilesOnly === true;

  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
    return NextResponse.json({ error: "Choose a valid age range." }, { status: 400 });
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 1 || maxDistanceKm > 500) {
    return NextResponse.json({ error: "Distance must be between 1 and 500 km." }, { status: 400 });
  }
  if (plusIntention && !ALLOWED_INTENTIONS.has(plusIntention)) {
    return NextResponse.json({ error: "Choose a valid TUNU+ dating intention filter." }, { status: 400 });
  }
  if (plusInterestId && !ALLOWED_INTERESTS.has(plusInterestId)) {
    return NextResponse.json({ error: "Choose a valid TUNU+ interest filter." }, { status: 400 });
  }

  const hasAdvancedFilters = Boolean(
    plusIntention || plusInterestId || plusVerifiedOnly || plusNewMembersOnly || plusCompleteProfilesOnly,
  );
  if (hasAdvancedFilters) {
    const plusStatus = await getTunuPlusStatus(env, session.user.id);
    if (!plusStatus.active) {
      return NextResponse.json({ error: "Advanced filters are a TUNU+ feature." }, { status: 403 });
    }
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(`
    INSERT INTO dating_preferences (
      user_id, min_age, max_age, max_distance_km, show_private_photo_profiles,
      plus_intention, plus_interest_id, plus_verified_only, plus_new_members_only, plus_complete_profiles_only,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      min_age = excluded.min_age,
      max_age = excluded.max_age,
      max_distance_km = excluded.max_distance_km,
      show_private_photo_profiles = excluded.show_private_photo_profiles,
      plus_intention = excluded.plus_intention,
      plus_interest_id = excluded.plus_interest_id,
      plus_verified_only = excluded.plus_verified_only,
      plus_new_members_only = excluded.plus_new_members_only,
      plus_complete_profiles_only = excluded.plus_complete_profiles_only,
      updated_at = excluded.updated_at
  `).bind(
    session.user.id,
    minAge,
    maxAge,
    maxDistanceKm,
    showPrivatePhotoProfiles ? 1 : 0,
    plusIntention,
    plusInterestId,
    plusVerifiedOnly ? 1 : 0,
    plusNewMembersOnly ? 1 : 0,
    plusCompleteProfilesOnly ? 1 : 0,
    now,
  ).run();

  return NextResponse.json({ ok: true });
}
