"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronUp, Heart, MapPin, X } from "lucide-react";
import OfficialBadge from "@/components/official-badge";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import SafetyMenu from "../safety-menu";
import DiscoverActions from "./discover-actions";
import DiscoverPhotoCarousel from "./discover-photo-carousel";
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
  deckMode?: boolean;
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

function LocationLine({ profile, className }: { profile: Profile; className: string }) {
  return (
    <p className={className}>
      <MapPin size={16} strokeWidth={2.3} />
      <span>{profile.locationText}{profile.distanceText ? ` · ${profile.distanceText}` : ""}</span>
    </p>
  );
}

export default function ProfileCard({ profile, photos, viewerPhotoId, showActions = true, priorityPhoto = false, deckMode = false }: Props) {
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
          <button type="button" className={sheet.close} onClick={() => setExpanded(false)} aria-label="Close full profile">
            <X size={20} strokeWidth={2} />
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
          <DiscoverActions
            key={`detail-actions-${profile.user_id}`}
            targetUserId={profile.user_id}
            displayName={profile.display_name}
            allowIntroductions={Boolean(profile.allow_introductions)}
            isSeeded={isSeeded}
            viewerPhotoId={viewerPhotoId || null}
            targetPhotoId={targetPhotoId}
            deckMode={deckMode}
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
        </div>
        <div className={`${styles.details} ${polish.details}`}>
          <div className={`${styles.identity} ${polish.identity}`}>
            <div>
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <span>{profile.display_name}, {profile.age}</span>
                {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
              </h2>
              <LocationLine profile={profile} className={`${styles.locationLine} ${polish.location}`} />
              {showActions ? (
                <button type="button" className={sheet.openButton} onClick={() => setExpanded(true)} aria-label={`View ${profile.display_name}'s full profile`}>
                  View full profile <ChevronUp size={14} strokeWidth={2.2} />
                </button>
              ) : null}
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
          {showActions && !expanded ? <DiscoverActions key={profile.user_id} targetUserId={profile.user_id} displayName={profile.display_name} allowIntroductions={Boolean(profile.allow_introductions)} isSeeded={isSeeded} viewerPhotoId={viewerPhotoId || null} targetPhotoId={targetPhotoId} deckMode={deckMode} /> : null}
        </div>
      </section>
      {fullProfile}
    </>
  );
}
