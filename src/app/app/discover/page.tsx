import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import SafetyMenu from "../safety-menu";
import DiscoverActions from "./discover-actions";
import DiscoverPhotoCarousel from "./discover-photo-carousel";
import DiscoverPreferences from "./discover-preferences";
import styles from "./discover.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function formatIntention(value: string | null) {
  if (!value) return null;
  const labels: Record<string, string> = {
    long_term: "Long-term relationship",
    dating: "Dating and seeing where it goes",
    casual: "Something casual",
    friendship: "Friendship first",
  };
  return labels[value] || value.replaceAll("_", " ");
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
  updated_at: number;
  photo_id: string | null;
  visibility: "public" | "after_match" | "approval_required" | null;
  interest_labels: string | null;
  interest_ids: string | null;
  prompt_key: string | null;
  prompt_answer: string | null;
};

export default async function DiscoverPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [viewer, preferences, viewerInterests, candidates] = await Promise.all([
    env.DB.prepare("SELECT city, latitude, longitude FROM profiles WHERE user_id = ?")
      .bind(session.user.id)
      .first<{ city: string | null; latitude: number | null; longitude: number | null }>(),
    env.DB.prepare("SELECT min_age, max_age, max_distance_km, show_private_photo_profiles FROM dating_preferences WHERE user_id = ?")
      .bind(session.user.id)
      .first<{ min_age: number; max_age: number; max_distance_km: number; show_private_photo_profiles: number }>(),
    env.DB.prepare("SELECT interest_id FROM profile_interests WHERE user_id = ?")
      .bind(session.user.id)
      .all<{ interest_id: string }>(),
    env.DB.prepare(`
      SELECT
        p.user_id,
        p.display_name,
        p.date_of_birth,
        p.city,
        p.country_code,
        p.latitude,
        p.longitude,
        p.show_distance,
        p.bio,
        p.dating_intention,
        p.updated_at,
        pp.id AS photo_id,
        pp.visibility,
        (
          SELECT GROUP_CONCAT(i.label, '||')
          FROM profile_interests pi
          JOIN interests i ON i.id = pi.interest_id
          WHERE pi.user_id = p.user_id
        ) AS interest_labels,
        (
          SELECT GROUP_CONCAT(pi.interest_id, '||')
          FROM profile_interests pi
          WHERE pi.user_id = p.user_id
        ) AS interest_ids,
        (
          SELECT pr.prompt_key
          FROM profile_prompts pr
          WHERE pr.user_id = p.user_id
          ORDER BY pr.position ASC
          LIMIT 1
        ) AS prompt_key,
        (
          SELECT pr.answer
          FROM profile_prompts pr
          WHERE pr.user_id = p.user_id
          ORDER BY pr.position ASC
          LIMIT 1
        ) AS prompt_answer
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id <> ?
        AND p.profile_completed_at IS NOT NULL
        AND p.is_discoverable = 1
        AND u.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
             OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (
          SELECT 1 FROM likes l
          WHERE l.sender_id = ? AND l.recipient_id = p.user_id
        )
        AND NOT EXISTS (
          SELECT 1 FROM passes ps
          WHERE ps.sender_id = ? AND ps.recipient_id = p.user_id
        )
      ORDER BY p.updated_at DESC
      LIMIT 80
    `)
      .bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id)
      .all<Candidate>(),
  ]);

  const minAge = preferences?.min_age ?? 21;
  const maxAge = preferences?.max_age ?? 45;
  const maxDistanceKm = preferences?.max_distance_km ?? 50;
  const showPrivatePhotoProfiles = preferences?.show_private_photo_profiles !== 0;
  const hasPreciseLocation = viewer?.latitude != null && viewer?.longitude != null;
  const myInterests = new Set(viewerInterests.results.map((item) => item.interest_id));

  const ranked = candidates.results
    .map((candidate) => {
      const age = getAge(candidate.date_of_birth);
      const distance = hasPreciseLocation && candidate.latitude != null && candidate.longitude != null
        ? distanceKm(viewer!.latitude!, viewer!.longitude!, candidate.latitude, candidate.longitude)
        : null;
      const sharedInterests = candidate.interest_ids
        ? candidate.interest_ids.split("||").filter((id) => myInterests.has(id)).length
        : 0;
      return { ...candidate, age, distance, sharedInterests };
    })
    .filter((candidate) => candidate.age >= minAge && candidate.age <= maxAge)
    .filter((candidate) => showPrivatePhotoProfiles || !candidate.visibility || candidate.visibility === "public")
    .filter((candidate) => candidate.distance == null || candidate.distance <= maxDistanceKm)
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

  const profile = ranked[0] || null;
  let profilePhotos: Array<{ id: string; visibility: "public" | "after_match" | "approval_required" }> = [];
  if (profile) {
    const rows = await env.DB.prepare(`
      SELECT id, visibility
      FROM profile_photos
      WHERE user_id = ?
      ORDER BY is_primary DESC, position ASC, created_at ASC
      LIMIT 6
    `).bind(profile.user_id).all<{ id: string; visibility: "public" | "after_match" | "approval_required" }>();
    profilePhotos = rows.results;
  }

  const locationText = profile
    ? [profile.city, countryName(profile.country_code)].filter(Boolean).join(", ")
    : "";
  const distanceText = profile?.show_distance && profile.distance != null
    ? profile.distance < 1 ? "Less than 1 km away" : `${Math.round(profile.distance)} km away`
    : null;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>DISCOVER</span>
          <h1>Women you might want to know.</h1>
        </div>
        <DiscoverPreferences
          minAge={minAge}
          maxAge={maxAge}
          maxDistanceKm={maxDistanceKm}
          showPrivatePhotoProfiles={showPrivatePhotoProfiles}
          hasPreciseLocation={hasPreciseLocation}
        />
      </header>

      {!profile ? (
        <section className={styles.emptyState}>
          <div className={styles.emptyMark}>✳</div>
          <h2>You&apos;re all caught up for now.</h2>
          <p>There are no unseen profiles inside your current filters. Try widening them or check back later.</p>
        </section>
      ) : (
        <div className={styles.layout}>
          <section className={styles.discoverCard}>
            <div className={styles.photo}>
              {profilePhotos.length ? (
                <DiscoverPhotoCarousel photos={profilePhotos} displayName={profile.display_name} />
              ) : (
                <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>
              )}
            </div>

            <div className={styles.details}>
              <div className={styles.identity}>
                <div>
                  <h2>{profile.display_name}, {profile.age}</h2>
                  <p>{locationText}{distanceText ? ` · ${distanceText}` : ""}</p>
                </div>
                <SafetyMenu targetUserId={profile.user_id} displayName={profile.display_name} />
              </div>

              {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
              {profile.interest_labels ? <div className={styles.tags}>{profile.interest_labels.split("||").map((item) => <span key={item}>{item}</span>)}</div> : null}
              {profile.sharedInterests > 0 ? <p className={styles.sharedNote}>{profile.sharedInterests} shared interest{profile.sharedInterests === 1 ? "" : "s"}</p> : null}
              {profile.prompt_key && profile.prompt_answer ? (
                <div className={styles.profilePrompt}>
                  <small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small>
                  <p>{profile.prompt_answer}</p>
                </div>
              ) : null}
              {profile.dating_intention ? <div className={styles.prompt}><small>LOOKING FOR</small><strong>{formatIntention(profile.dating_intention)}</strong></div> : null}
              <DiscoverActions targetUserId={profile.user_id} />
            </div>
          </section>

          <aside className={styles.rail}>
            <section className={styles.railCard}>
              <div className={styles.railHeading}>
                <div><span className={styles.railIcon}>⌁</span><strong>Your preferences</strong></div>
              </div>
              <p>Women · {minAge}–{maxAge}{hasPreciseLocation ? ` · within ${maxDistanceKm} km` : ""}</p>
              <div className={styles.preferenceChips}><span>{minAge}–{maxAge}</span>{hasPreciseLocation ? <span>Within {maxDistanceKm} km</span> : <span>City-based</span>}</div>
            </section>

            <section className={styles.railCard}>
              <div className={styles.railHeading}><div><span className={styles.railIcon}>◌</span><strong>Private photos</strong></div></div>
              <p>Some women keep photos blurred until a match or until they choose to share them. Violet never exposes the original before access is allowed.</p>
            </section>

            <section className={`${styles.railCard} ${styles.softCard}`}>
              <span className={styles.eyebrow}>A KINDER INTERNET</span>
              <strong>Take your time.</strong>
              <p>Notice the details, trust your boundaries, and like someone when you genuinely want to know more.</p>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
