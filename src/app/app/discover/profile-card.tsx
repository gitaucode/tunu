import { Heart, MapPin } from "lucide-react";
import OfficialBadge from "@/components/official-badge";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import SafetyMenu from "../safety-menu";
import DiscoverActions from "./discover-actions";
import DiscoverPhotoCarousel from "./discover-photo-carousel";
import SeededProfileInfo from "./seeded-profile-info";
import styles from "./discover.module.css";
import polish from "./discover-card-polish.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type Profile = {
  user_id: string;
  display_name: string;
  age: number;
  locationText: string;
  distanceText: string | null;
  bio: string;
  dating_intention: string | null;
  interest_labels: string | null;
  sharedInterests: number;
  prompt_key: string | null;
  prompt_answer: string | null;
  allow_introductions: number;
  photo_id: string | null;
  is_seeded: number;
  is_verified: number;
};

type Props = {
  profile: Profile;
  photos: Photo[];
  viewerPhotoId?: string | null;
  showActions?: boolean;
  priorityPhoto?: boolean;
};

function formatIntention(value: string | null) {
  if (!value) return null;
  const labels: Record<string, string> = {
    long_term: "Long-term relationship",
    long_open_short: "Long-term, open to short",
    dating: "Dating and seeing where it goes",
    short_open_long: "Short-term, open to long",
    casual: "Something casual",
    friendship: "Friendship first",
    figuring_out: "Still figuring it out",
  };
  return labels[value] || value.replaceAll("_", " ");
}

export default function ProfileCard({ profile, photos, viewerPhotoId, showActions = true, priorityPhoto = false }: Props) {
  const isSeeded = Boolean(profile.is_seeded);
  const isVerified = Boolean(profile.is_verified);

  return (
    <section className={`${styles.discoverCard} ${polish.card}`}>
      <div className={`${styles.photo} ${polish.photo}`}>
        {photos.length ? (
          <DiscoverPhotoCarousel
            key={profile.user_id}
            photos={photos}
            displayName={profile.display_name}
            preloadNext={showActions}
            priority={priorityPhoto}
          />
        ) : <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>}
      </div>
      <div className={`${styles.details} ${polish.details}`}>
        <div className={`${styles.identity} ${polish.identity}`}>
          <div>
            <h2 style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <span>{profile.display_name}, {profile.age}</span>
              {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
            </h2>
            <p className={`${styles.locationLine} ${polish.location}`}><MapPin size={16} strokeWidth={2.3} /><span>{profile.locationText}{profile.distanceText ? ` · ${profile.distanceText}` : ""}</span></p>
          </div>
          {showActions ? (
            <div className={polish.safety}>
              {isSeeded
                ? <SeededProfileInfo />
                : <SafetyMenu variant="overlay" targetUserId={profile.user_id} displayName={profile.display_name} />}
            </div>
          ) : null}
        </div>
        {profile.dating_intention ? <div className={`${styles.prompt} ${polish.intent}`}><Heart size={15} fill="currentColor" /><strong>{formatIntention(profile.dating_intention)}</strong></div> : null}
        {profile.bio ? <p className={`${styles.bio} ${polish.bio}`}>{profile.bio}</p> : null}
        {profile.interest_labels ? <div className={`${styles.tags} ${polish.tags}`}>{profile.interest_labels.split("||").map((item) => <span key={item}>{item}</span>)}</div> : null}
        {profile.sharedInterests > 0 ? <p className={`${styles.sharedNote} ${polish.shared}`}>{profile.sharedInterests} shared interest{profile.sharedInterests === 1 ? "" : "s"}</p> : null}
        {profile.prompt_key && profile.prompt_answer ? <div className={`${styles.profilePrompt} ${polish.profilePrompt}`}><small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small><p>{profile.prompt_answer}</p></div> : null}
        {showActions ? <DiscoverActions key={profile.user_id} targetUserId={profile.user_id} displayName={profile.display_name} allowIntroductions={Boolean(profile.allow_introductions)} isSeeded={isSeeded} viewerPhotoId={viewerPhotoId || null} targetPhotoId={photos[0]?.id || profile.photo_id || null} /> : null}
      </div>
    </section>
  );
}
