import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppSettings } from "@/lib/app-settings";
import { getProductSettings } from "@/lib/product-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import { ArrowUpRightIcon } from "@/components/directional-icons";
import DiscoverPreferences from "../discover/discover-preferences";
import MeetFeed from "./meet-feed";
import styles from "../discover/discover.module.css";
import polish from "../discover/discover-card-polish.module.css";


function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function countryName(code: string | null) {
  if (!code) return null;
  const names: Record<string, string> = {
    KE: "Kenya", UG: "Uganda", TZ: "Tanzania", RW: "Rwanda", ZA: "South Africa",
    GB: "United Kingdom", US: "United States", CA: "Canada",
  };
  return names[code] || code;
}

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(h));
}

type DiscoveryKey = "long-term" | "coffee" | "books" | "creatives" | "outdoors" | "travel" | "night-owls" | "nearby" | "new-here";

const DISCOVERY_LABELS: Record<DiscoveryKey, string> = {
  "long-term": "Long-term relationship",
  coffee: "Coffee dates",
  books: "Book lovers",
  creatives: "Creatives",
  outdoors: "Outdoors",
  travel: "Travel lovers",
  "night-owls": "Night owls",
  nearby: "Nearby",
  "new-here": "New here",
};

function isDiscoveryKey(value: string | undefined): value is DiscoveryKey {
  return Boolean(value && value in DISCOVERY_LABELS);
}

type Candidate = {
  user_id: string;
  display_name: string;
  date_of_birth: string;
  city: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  show_distance: number;
  bio: string;
  dating_intention: string | null;
  public_orientation: string | null;
  public_zodiac: string | null;
  updated_at: number;
  profile_completed_at: number | null;
  is_seeded: number;
  is_verified: number;
  is_plus: number;
  allow_introductions: number;
  photo_id: string | null;
  visibility: "public" | "after_match" | "approval_required" | null;
  interest_labels: string | null;
  interest_ids: string | null;
  prompt_key: string | null;
  prompt_answer: string | null;
  photo_count: number;
};

type RankedCandidate = Candidate & { age: number; distance: number | null; sharedInterests: number };
type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

function matchesDiscovery(candidate: RankedCandidate, key: DiscoveryKey, viewerCity: string | null) {
  const interests = new Set((candidate.interest_ids || "").split("||").filter(Boolean));
  if (key === "long-term") return ["life_partner", "long_term", "serious_dating"].includes(candidate.dating_intention || "");
  if (key === "coffee") return ["cafes", "coffee"].some((id) => interests.has(id));
  if (key === "books") return ["reading", "books"].some((id) => interests.has(id));
  if (key === "creatives") return ["photography", "art", "writing", "design", "fashion", "makeup", "dancing", "music", "movies"].some((id) => interests.has(id));
  if (key === "outdoors") return ["hiking", "running", "swimming", "cycling", "nature", "fitness", "beach"].some((id) => interests.has(id));
  if (key === "travel") return interests.has("travel");
  if (key === "night-owls") return ["clubbing", "live_music", "festivals", "karaoke", "nightlife"].some((id) => interests.has(id));
  if (key === "nearby") {
    if (candidate.distance != null) return candidate.distance <= 20;
    return Boolean(viewerCity && candidate.city && candidate.city.toLowerCase() === viewerCity.toLowerCase());
  }
  if (key === "new-here") {
    if (candidate.is_seeded || !candidate.profile_completed_at) return false;
    return candidate.profile_completed_at >= Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  }
  return true;
}

export default async function SwipePage({ searchParams }: { searchParams: Promise<{ discover?: string }> }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const discoveryKey = isDiscoveryKey(params.discover) ? params.discover : null;
  const discoveryLabel = discoveryKey ? DISCOVERY_LABELS[discoveryKey] : null;

  const env = await getCloudflareEnv();
  const [viewer, preferences, viewerInterests, candidates, appSettings, productSettings, plusStatus] = await Promise.all([
    env.DB.prepare(`
      SELECT p.city, p.latitude, p.longitude,
        (SELECT pp.id FROM profile_photos pp WHERE pp.user_id = p.user_id ORDER BY pp.is_primary DESC, pp.position ASC, pp.created_at ASC LIMIT 1) AS photo_id
      FROM profiles p WHERE p.user_id = ?
    `).bind(session.user.id).first<{ city: string | null; latitude: number | null; longitude: number | null; photo_id: string | null }>(),
    env.DB.prepare(`
      SELECT min_age, max_age, max_distance_km, show_private_photo_profiles,
        plus_intention, plus_interest_id, plus_verified_only, plus_new_members_only, plus_complete_profiles_only
      FROM dating_preferences WHERE user_id = ?
    `)
      .bind(session.user.id).first<{
        min_age: number;
        max_age: number;
        max_distance_km: number;
        show_private_photo_profiles: number;
        plus_intention: string | null;
        plus_interest_id: string | null;
        plus_verified_only: number;
        plus_new_members_only: number;
        plus_complete_profiles_only: number;
      }>(),
    env.DB.prepare("SELECT interest_id FROM profile_interests WHERE user_id = ?")
      .bind(session.user.id).all<{ interest_id: string }>(),
    env.DB.prepare(`
      SELECT p.user_id,p.display_name,p.date_of_birth,p.city,p.country_code,p.latitude,p.longitude,p.show_distance,p.bio,p.dating_intention,p.updated_at,p.profile_completed_at,p.is_seeded,p.is_verified,
        (SELECT CASE WHEN pa.orientation = 'self_describe' THEN pa.orientation_custom ELSE pa.orientation END FROM profile_attributes pa WHERE pa.user_id = p.user_id AND pa.show_orientation = 1) AS public_orientation,
        (SELECT pa.zodiac_sign FROM profile_attributes pa WHERE pa.user_id = p.user_id AND pa.show_zodiac = 1) AS public_zodiac,
        CASE WHEN EXISTS (
          SELECT 1 FROM tunu_plus_entitlements tpe
          WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
        ) THEN 1 ELSE 0 END AS is_plus,
        COALESCE((SELECT us.allow_introductions FROM user_settings us WHERE us.user_id = p.user_id),0) AS allow_introductions,
        pp.id AS photo_id,pp.visibility,
        (SELECT COUNT(*) FROM profile_photos pc WHERE pc.user_id = p.user_id) AS photo_count,
        (SELECT GROUP_CONCAT(i.label,'||') FROM profile_interests pi JOIN interests i ON i.id = pi.interest_id WHERE pi.user_id = p.user_id) AS interest_labels,
        (SELECT GROUP_CONCAT(pi.interest_id,'||') FROM profile_interests pi WHERE pi.user_id = p.user_id) AS interest_ids,
        (SELECT pr.prompt_key FROM profile_prompts pr WHERE pr.user_id = p.user_id ORDER BY pr.position ASC LIMIT 1) AS prompt_key,
        (SELECT pr.answer FROM profile_prompts pr WHERE pr.user_id = p.user_id ORDER BY pr.position ASC LIMIT 1) AS prompt_answer
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id <> ? AND p.profile_completed_at IS NOT NULL AND p.is_discoverable = 1 AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id) OR (b.blocker_id = p.user_id AND b.blocked_id = ?))
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.reported_user_id = p.user_id)
        AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.sender_id = ? AND l.recipient_id = p.user_id)
        AND NOT EXISTS (
          SELECT 1 FROM seeded_profile_actions spa
          WHERE spa.viewer_user_id = ? AND spa.seeded_user_id = p.user_id AND spa.action = 'interest'
        )
        AND (
          COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
          OR NOT EXISTS (
            SELECT 1 FROM tunu_plus_entitlements tpe
            WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
          )
          OR EXISTS (
            SELECT 1 FROM likes incognito_like
            WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = ?
          )
        )
      ORDER BY p.updated_at DESC LIMIT 120
    `).bind(
      session.user.id,
      session.user.id,
      session.user.id,
      session.user.id,
      session.user.id,
      session.user.id,
      session.user.id,
    ).all<Candidate>(),
    getAppSettings(env.DB),
    getProductSettings(env.DB),
    getTunuPlusStatus(env, session.user.id),
  ]);

  const minAge = preferences?.min_age ?? 21;
  const maxAge = preferences?.max_age ?? 45;
  const maxDistanceKm = preferences?.max_distance_km ?? 50;
  const showPrivatePhotoProfiles = preferences?.show_private_photo_profiles !== 0;
  const plusIntention = plusStatus.active ? preferences?.plus_intention || null : null;
  const plusInterestId = plusStatus.active ? preferences?.plus_interest_id || null : null;
  const plusVerifiedOnly = plusStatus.active && Boolean(preferences?.plus_verified_only);
  const plusNewMembersOnly = plusStatus.active && Boolean(preferences?.plus_new_members_only);
  const plusCompleteProfilesOnly = plusStatus.active && Boolean(preferences?.plus_complete_profiles_only);
  const newMemberCutoff = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  const hasPreciseLocation = viewer?.latitude != null && viewer?.longitude != null;
  const myInterests = new Set(viewerInterests.results.map((item) => item.interest_id));

  const eligible = candidates.results.map((candidate) => {
    const age = getAge(candidate.date_of_birth);
    const distance = hasPreciseLocation && candidate.latitude != null && candidate.longitude != null
      ? distanceKm(viewer!.latitude!, viewer!.longitude!, candidate.latitude, candidate.longitude)
      : null;
    const sharedInterests = candidate.interest_ids ? candidate.interest_ids.split("||").filter((id) => myInterests.has(id)).length : 0;
    return { ...candidate, age, distance, sharedInterests };
  }).filter((candidate) => candidate.age >= minAge && candidate.age <= maxAge)
    .filter((candidate) => showPrivatePhotoProfiles || !candidate.visibility || candidate.visibility === "public")
    .filter((candidate) => candidate.distance == null || candidate.distance <= maxDistanceKm)
    .filter((candidate) => !plusIntention || candidate.dating_intention === plusIntention)
    .filter((candidate) => !plusInterestId || (candidate.interest_ids || "").split("||").includes(plusInterestId))
    .filter((candidate) => !plusVerifiedOnly || Boolean(candidate.is_verified))
    .filter((candidate) => !plusNewMembersOnly || (!candidate.is_seeded && Boolean(candidate.profile_completed_at && candidate.profile_completed_at >= newMemberCutoff)))
    .filter((candidate) => !plusCompleteProfilesOnly || Number(candidate.photo_count || 0) >= 3)
    .filter((candidate) => !discoveryKey || matchesDiscovery(candidate, discoveryKey, viewer?.city || null))
    .sort((a, b) => {
      const aSameCity = viewer?.city && a.city?.toLowerCase() === viewer.city.toLowerCase() ? 1 : 0;
      const bSameCity = viewer?.city && b.city?.toLowerCase() === viewer.city.toLowerCase() ? 1 : 0;
      if (aSameCity !== bSameCity) return bSameCity - aSameCity;
      if (a.sharedInterests !== b.sharedInterests) return b.sharedInterests - a.sharedInterests;
      if (a.distance != null && b.distance != null && a.distance !== b.distance) return a.distance - b.distance;
      if (a.distance != null && b.distance == null) return -1;
      if (a.distance == null && b.distance != null) return 1;
      return b.updated_at - a.updated_at;
    });

  const realCandidates = eligible.filter((candidate) => !candidate.is_seeded);
  const seededCandidates = appSettings.seededProfilesEnabled ? eligible.filter((candidate) => Boolean(candidate.is_seeded)) : [];
  const seededSlots = appSettings.seededProfilesEnabled ? Math.max(0, productSettings.discoveryPoolTarget - realCandidates.length) : 0;
  const ranked = seededSlots > 0
    ? [...realCandidates, ...seededCandidates.slice(0, seededSlots)]
    : realCandidates;

  const meetFeedSize = Math.max(productSettings.swipeDeckSize, 20);
  const visibleProfiles = ranked.slice(0, meetFeedSize);
  const photoRows = await Promise.all(visibleProfiles.map(async (profile) => {
    const rows = await env.DB.prepare(`SELECT id, visibility FROM profile_photos WHERE user_id = ? ORDER BY is_primary DESC, position ASC, created_at ASC LIMIT 6`)
      .bind(profile.user_id).all<Photo>();
    return rows.results;
  }));

  const cards = visibleProfiles.map((profile, index) => {
    const locationText = [profile.city, countryName(profile.country_code)].filter(Boolean).join(", ");
    const distanceText = profile.show_distance && profile.distance != null
      ? profile.distance < 1 ? "Less than 1 km away" : `${Math.round(profile.distance)} km away`
      : null;
    return {
      profile: { ...profile, allow_introductions: appSettings.introductionsEnabled ? profile.allow_introductions : 0, locationText, distanceText },
      photos: photoRows[index] || [],
    };
  });

  return (
    <main className={`${styles.page} ${polish.pageClip}`}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>{discoveryLabel ? "DISCOVER" : "MEET"}</span>
          <h1>{discoveryLabel ? <>Explore <span>{discoveryLabel.toLowerCase()}.</span></> : <>Meet at <span>your pace.</span></>}</h1>
          <p className={styles.intro}>{discoveryLabel ? "A focused stream from Discover. Scroll when you’re ready." : "No snap decisions. Scroll through people, and tap Interested when someone catches your attention."}</p>
        </div>
        <DiscoverPreferences
          minAge={minAge}
          maxAge={maxAge}
          maxDistanceKm={maxDistanceKm}
          showPrivatePhotoProfiles={showPrivatePhotoProfiles}
          hasPreciseLocation={hasPreciseLocation}
          plusActive={plusStatus.active}
          plusIntention={preferences?.plus_intention || null}
          plusInterestId={preferences?.plus_interest_id || null}
          plusVerifiedOnly={Boolean(preferences?.plus_verified_only)}
          plusNewMembersOnly={Boolean(preferences?.plus_new_members_only)}
          plusCompleteProfilesOnly={Boolean(preferences?.plus_complete_profiles_only)}
        />
      </header>

      <div className={styles.contextBar}>
        <span>{discoveryLabel || `Women · ${minAge}–${maxAge} · ${hasPreciseLocation ? `Within ${maxDistanceKm} km` : "City-based"}`}</span>
        <Link href="/app/discover">Browse Discover <ArrowUpRightIcon size={13} /></Link>
      </div>

      <MeetFeed
        cards={cards}
        viewerPhotoId={viewer?.photo_id || null}
        discoveryLabel={discoveryLabel}
        plusActive={plusStatus.active}
      />
    </main>
  );
}
