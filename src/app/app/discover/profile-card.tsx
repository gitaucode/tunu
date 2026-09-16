"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Heart, MapPin } from "lucide-react";
import OfficialBadge from "@/components/official-badge";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import SafetyMenu from "../safety-menu";
import DiscoverActions from "./discover-actions";
import DiscoverPhotoCarousel from "./discover-photo-carousel";
import ProfileDetailActions from "./profile-detail-actions";
import SeededProfileInfo from "./seeded-profile-info";
import styles from "./discover.module.css";
import polish from "./discover-card-polish.module.css";
import sheet from "./profile-details-sheet.module.css";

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

function EyeOpenIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="13" r="2" stroke="currentColor" strokeLinejoin="round" />
      <path d="M12 7.5C7.69517 7.5 4.47617 11.0833 3.39473 12.4653C3.14595 12.7832 3.14595 13.2168 3.39473 13.5347C4.47617 14.9167 7.69517 18.5 12 18.5C16.3048 18.5 19.5238 14.9167 20.6053 13.5347C20.8541 13.2168 20.8541 12.7832 20.6053 12.4653C19.5238 11.0833 16.3048 7.5 12 7.5Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4.71 3.29a1 1 0 0 0-1.42 1.42l5.63 5.63a3.5 3.5 0 0 0 4.74 4.74l5.63 5.63a1 1 0 0 0 1.42 0 1 1 0 0 0 0-1.42zM12 13.5a1.5 1.5 0 0 1-1.5-1.5v-.07l1.56 1.56z" />
      <path d="M12.22 17c-4.3.1-7.12-3.59-8-5a13.7 13.7 0 0 1 2.24-2.72L5 7.87a15.89 15.89 0 0 0-2.87 3.63 1 1 0 0 0 0 1c.63 1.09 4 6.5 9.89 6.5h.25a9.48 9.48 0 0 0 3.23-.67l-1.58-1.58a7.74 7.74 0 0 1-1.7.25z" />
      <path d="M21.87 11.5c-.64-1.11-4.17-6.68-10.14-6.5a9.48 9.48 0 0 0-3.23.67l1.58 1.58a7.74 7.74 0 0 1 1.7-.25c4.29-.11 7.11 3.59 8 5a13.7 13.7 0 0 1-2.29 2.72L19 16.13a15.89 15.89 0 0 0 2.91-3.63 1 1 0 0 0-.04-1z" />
    </svg>
  );
}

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

function LocationLine({ profile, className }: { profile: Profile; className: string }) {
  return (
    <p className={className}>
      <MapPin size={16} strokeWidth={2.3} />
      <span>{profile.locationText}{profile.distanceText ? ` · ${profile.distanceText}` : ""}</span>
    </p>
  );
}

export default function ProfileCard({ profile, photos, viewerPhotoId, showActions = true, priorityPhoto = false }: Props) {
  const isSeeded = Boolean(profile.is_seeded);
  const isVerified = Boolean(profile.is_verified);
  const [expanded, setExpanded] = useState(false);
  const interestLabels = profile.interest_labels?.split("||").filter(Boolean) || [];
  const targetPhotoId = photos[0]?.id || profile.photo_id || null;

  useEffect(() => {
    if (!expanded) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExpanded(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const fullProfile = showActions && expanded && typeof document !== "undefined" ? createPortal(
    <div
      className={sheet.backdrop}
      data-no-swipe
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setExpanded(false);
      }}
    >
      <section className={sheet.sheet} role="dialog" aria-modal="true" aria-labelledby={`profile-details-${profile.user_id}`}>
        <div className={sheet.hero}>
          {photos.length ? (
            <DiscoverPhotoCarousel
              key={`detail-${profile.user_id}`}
              photos={photos}
              displayName={profile.display_name}
              preloadNext
            />
          ) : <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>}
          <button type="button" className={sheet.close} onClick={() => setExpanded(false)} aria-label="Hide full profile" title="Hide profile">
            <EyeOffIcon />
          </button>
        </div>

        <div className={sheet.scroll}>
          <div className={sheet.identity}>
            <div>
              <h2 id={`profile-details-${profile.user_id}`}>
                <span>{profile.display_name}, {profile.age}</span>
                {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
              </h2>
              <LocationLine profile={profile} className={sheet.location} />
            </div>
            <div className={sheet.safety}>
              {isSeeded
                ? <SeededProfileInfo />
                : <SafetyMenu variant="overlay" targetUserId={profile.user_id} displayName={profile.display_name} />}
            </div>
          </div>

          {profile.dating_intention ? <div className={sheet.intent}><Heart size={15} fill="currentColor" /><strong>{formatIntention(profile.dating_intention)}</strong></div> : null}
          {profile.bio ? <p className={sheet.bio}>{profile.bio}</p> : null}
          {interestLabels.length ? <div className={sheet.tags}>{interestLabels.map((item) => <span key={item}>{item}</span>)}</div> : null}
          {profile.sharedInterests > 0 ? <p className={sheet.shared}>{profile.sharedInterests} shared interest{profile.sharedInterests === 1 ? "" : "s"}</p> : null}
          {profile.prompt_key && profile.prompt_answer ? (
            <div className={sheet.prompt}>
              <small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small>
              <p>{profile.prompt_answer}</p>
            </div>
          ) : null}
        </div>

        <div className={sheet.actions}>
          <ProfileDetailActions
            targetUserId={profile.user_id}
            displayName={profile.display_name}
            viewerPhotoId={viewerPhotoId || null}
            targetPhotoId={targetPhotoId}
            onDismiss={() => setExpanded(false)}
          />
        </div>
      </section>
    </div>,
    document.body,
  ) : null;

  return (
    <>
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
          {showActions ? (
            <button
              type="button"
              className={sheet.openButton}
              onClick={() => setExpanded(true)}
              aria-label={`View ${profile.display_name}'s full profile`}
              title="View profile"
            >
              <EyeOpenIcon />
            </button>
          ) : null}
        </div>
        <div className={`${styles.details} ${polish.details}`}>
          <div className={`${styles.identity} ${polish.identity}`}>
            <div>
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <span>{profile.display_name}, {profile.age}</span>
                {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
              </h2>
              <LocationLine profile={profile} className={`${styles.locationLine} ${polish.location}`} />
            </div>
            {showActions && !expanded ? (
              <div className={polish.safety}>
                {isSeeded
                  ? <SeededProfileInfo />
                  : <SafetyMenu variant="overlay" targetUserId={profile.user_id} displayName={profile.display_name} />}
              </div>
            ) : null}
          </div>
          {profile.dating_intention ? <div className={`${styles.prompt} ${polish.intent}`}><Heart size={15} fill="currentColor" /><strong>{formatIntention(profile.dating_intention)}</strong></div> : null}
          {profile.bio ? <p className={`${styles.bio} ${polish.bio}`}>{profile.bio}</p> : null}
          {interestLabels.length ? <div className={`${styles.tags} ${polish.tags}`}>{interestLabels.map((item) => <span key={item}>{item}</span>)}</div> : null}
          {profile.sharedInterests > 0 ? <p className={`${styles.sharedNote} ${polish.shared}`}>{profile.sharedInterests} shared interest{profile.sharedInterests === 1 ? "" : "s"}</p> : null}
          {profile.prompt_key && profile.prompt_answer ? <div className={`${styles.profilePrompt} ${polish.profilePrompt}`}><small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small><p>{profile.prompt_answer}</p></div> : null}
          {showActions && !expanded ? <DiscoverActions key={profile.user_id} targetUserId={profile.user_id} displayName={profile.display_name} allowIntroductions={Boolean(profile.allow_introductions)} isSeeded={isSeeded} viewerPhotoId={viewerPhotoId || null} targetPhotoId={targetPhotoId} /> : null}
        </div>
      </section>
      {fullProfile}
    </>
  );
}
