import Link from "next/link";
import { redirect } from "next/navigation";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { ArrowUpRightIcon } from "@/components/directional-icons";
import DiscoverPreferences from "../discover/discover-preferences";
import MeetFeed from "./meet-feed";
import styles from "../discover/discover.module.css";
import polish from "../discover/discover-card-polish.module.css";


import { getDiscoveryPool, countryName, isDiscoveryKey, DISCOVERY_LABELS } from "@/lib/services/discovery";
type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

export default async function SwipePage({ searchParams }: { searchParams: Promise<{ discover?: string }> }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const discoveryKey = isDiscoveryKey(params.discover) ? params.discover : null;
  const discoveryLabel = discoveryKey ? DISCOVERY_LABELS[discoveryKey] : null;

  const env = await getCloudflareEnv();
  const { ranked, viewer, preferences, appSettings, productSettings, plusStatus, minAge, maxAge, maxDistanceKm, showPrivatePhotoProfiles, hasPreciseLocation } = await getDiscoveryPool(env, session.user.id, discoveryKey);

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
