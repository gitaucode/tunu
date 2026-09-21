"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, ChevronUp, Eye, Heart, LockKeyhole, MapPin, MessageCircle, ShieldCheck, X } from "lucide-react";
import OfficialBadge from "@/components/official-badge";
import PlusMemberBadge from "@/components/plus-member-badge";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import { DATING_INTENTION_OPTIONS, labelFor, zodiacDisplay } from "@/lib/profile-attributes";
import SafetyMenu from "../safety-menu";
import DiscoverActions from "./discover-actions";
import DiscoverPhotoCarousel from "./discover-photo-carousel";
import ProfileDetailActions from "./profile-detail-actions";
import SeededProfileInfo from "./seeded-profile-info";
import styles from "./discover.module.css";
import polish from "./discover-card-polish.module.css";
import sheet from "./profile-details-sheet.module.css";
import trustStyles from "./profile-trust.module.css";

type Photo = { id: string; visibility: "public" | "after_match" | "approval_required" };

type Profile = {
  user_id: string;
  display_name: string;
  age: number;
  locationText: string;
  distanceText: string | null;
  bio: string;
  dating_intention: string | null;
  public_orientation: string | null;
  public_zodiac: string | null;
  interest_labels: string | null;
  sharedInterests: number;
  prompt_key: string | null;
  prompt_answer: string | null;
  allow_introductions: number;
  photo_id: string | null;
  is_seeded: number;
  is_verified: number;
  is_plus: number;
};

type Props = {
  profile: Profile;
  photos: Photo[];
  viewerPhotoId?: string | null;
  showActions?: boolean;
  priorityPhoto?: boolean;
  viewerPlusActive?: boolean;
  variant?: "default" | "swipe" | "meet";
};

function formatIntention(value: string | null) {
  if (!value) return null;
  return labelFor(DATING_INTENTION_OPTIONS, value);
}

function LocationLine({ profile, className }: { profile: Profile; className: string }) {
  return (
    <p className={className}>
      <MapPin size={16} strokeWidth={2.3} />
      <span>{profile.locationText}{profile.distanceText ? ` · ${profile.distanceText}` : ""}</span>
    </p>
  );
}

export default function ProfileCard({ profile, photos, viewerPhotoId, showActions = true, priorityPhoto = false, viewerPlusActive = false, variant = "default" }: Props) {
  const isSeeded = Boolean(profile.is_seeded);
  const isVerified = Boolean(profile.is_verified);
  const isPlus = Boolean(profile.is_plus);
  const [expanded, setExpanded] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const historyPushedRef = useRef(false);
  const detailGestureRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const interestLabels = profile.interest_labels?.split("||").filter(Boolean) || [];
  const targetPhotoId = photos[0]?.id || profile.photo_id || null;
  const historyMarker = `tunu-profile-${profile.user_id}`;
  const swipeVariant = variant === "swipe";
  const meetVariant = variant === "meet";
  const immersiveVariant = swipeVariant || meetVariant;
  const hasPrivatePhotos = photos.some((photo) => photo.visibility !== "public");
  const publicDetails = [
    profile.public_orientation ? profile.public_orientation.replaceAll("_", " ") : null,
    zodiacDisplay(profile.public_zodiac),
  ].filter((value): value is string => Boolean(value));
  const safetyControl = showActions && !expanded
    ? (isSeeded
      ? <SeededProfileInfo />
      : <SafetyMenu variant="overlay" targetUserId={profile.user_id} displayName={profile.display_name} />)
    : null;

  function openExpanded() {
    if (!showActions || expanded) return;

    if (typeof window !== "undefined") {
      const currentState = window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {};
      window.history.pushState({ ...currentState, tunuProfileOverlay: historyMarker }, "", window.location.href);
      historyPushedRef.current = true;
    }

    setExpanded(true);
  }

  function closeExpanded() {
    let shouldPopHistory = false;

    if (typeof window !== "undefined" && historyPushedRef.current) {
      const state = window.history.state as { tunuProfileOverlay?: string } | null;
      shouldPopHistory = state?.tunuProfileOverlay === historyMarker;
    }

    historyPushedRef.current = false;
    setExpanded(false);

    if (shouldPopHistory) {
      window.setTimeout(() => window.history.back(), 0);
    }
  }

  useEffect(() => {
    if (!expanded) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("tunu-profile-open");

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeExpanded();
    }

    function onPopState() {
      historyPushedRef.current = false;
      setExpanded(false);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove("tunu-profile-open");
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", onPopState);
    };
  }, [expanded]);

  const fullProfile = showActions && expanded && typeof document !== "undefined" ? createPortal(
    <div className={sheet.backdrop} data-no-swipe role="presentation">
      <section className={sheet.sheet} role="dialog" aria-modal="true" aria-labelledby={`profile-details-${profile.user_id}`}>
        <button type="button" className={sheet.close} onClick={closeExpanded} aria-label="Close full profile">
          <X size={22} strokeWidth={2} />
        </button>

        <div className={sheet.scroll}>
          <div className={sheet.hero}>
            {photos.length ? (
              <DiscoverPhotoCarousel
                key={`detail-${profile.user_id}`}
                photos={photos}
                displayName={profile.display_name}
                preloadNext
                priority
                variant="immersive"
                activeIndex={photoIndex}
                onIndexChange={setPhotoIndex}
              />
            ) : <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>}

            <div className={sheet.heroSafety}>
              {isSeeded
                ? <SeededProfileInfo />
                : <SafetyMenu variant="overlay" targetUserId={profile.user_id} displayName={profile.display_name} />}
            </div>

            <div className={sheet.heroMeta}>
              <h2 id={`profile-details-${profile.user_id}`}>
                <span>{profile.display_name}, {profile.age}</span>
                {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
                {isPlus ? <PlusMemberBadge size={19} /> : null}
              </h2>
              <LocationLine profile={profile} className={sheet.location} />
            </div>
          </div>

          <div className={sheet.content}>
            {profile.dating_intention ? (
              <div className={sheet.intent}><Heart size={15} fill="currentColor" /><strong>{formatIntention(profile.dating_intention)}</strong></div>
            ) : null}

            {profile.bio ? (
              <section className={sheet.section}>
                <span className={sheet.sectionLabel}>ABOUT</span>
                <p className={sheet.bio}>{profile.bio}</p>
              </section>
            ) : null}

            {interestLabels.length ? (
              <section className={sheet.section}>
                <div className={sheet.sectionHeading}>
                  <span className={sheet.sectionLabel}>INTERESTS</span>
                  {profile.sharedInterests > 0 ? <strong>{profile.sharedInterests} shared</strong> : null}
                </div>
                <div className={sheet.tags}>
                  {interestLabels.slice(0, 6).map((item) => <span key={item}>{item}</span>)}
                  {interestLabels.length > 6 ? <span className={sheet.moreTag}>+{interestLabels.length - 6}</span> : null}
                </div>
              </section>
            ) : null}

            {profile.prompt_key && profile.prompt_answer ? (
              <section className={`${sheet.section} ${sheet.prompt}`}>
                <small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small>
                <p>{profile.prompt_answer}</p>
              </section>
            ) : null}

            {publicDetails.length ? (
              <section className={`${sheet.section} ${trustStyles.publicDetails}`} aria-label="Profile details">
                {publicDetails.map((detail) => <span key={detail}>{detail}</span>)}
              </section>
            ) : null}

            <section className={`${sheet.section} ${trustStyles.conversation}`}>
              <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
              <div>
                <strong>{profile.allow_introductions ? "Open to an introduction" : "Messages after matching"}</strong>
                <p>{profile.allow_introductions
                  ? `You can send ${profile.display_name} one thoughtful introduction before matching.`
                  : `Show interest first. You can message ${profile.display_name} if it becomes a match.`}</p>
              </div>
            </section>

            <section className={`${sheet.section} ${trustStyles.trust}`}>
              <div className={trustStyles.trustHeading}><ShieldCheck size={18} strokeWidth={1.8} aria-hidden="true" /><strong>Trust &amp; privacy</strong></div>
              <ul>
                <li>{isVerified ? "TUNU has verified this profile." : "Profile details are provided by the member."}</li>
                {hasPrivatePhotos ? <li><LockKeyhole size={14} strokeWidth={1.8} aria-hidden="true" /> Private photos follow the member&apos;s reveal setting.</li> : null}
                <li>Use the shield above to report or block at any time.</li>
              </ul>
            </section>

            <div className={sheet.profileEnd} aria-hidden="true">
              <img src="/pwa/tunu-192.png?v=2" alt="" width={20} height={20} style={{ display: "block", width: 20, height: 20, borderRadius: 4, opacity: 0.55 }} />
            </div>
          </div>
        </div>

        <div className={sheet.actions}>
          {meetVariant ? (
            <DiscoverActions
              targetUserId={profile.user_id}
              displayName={profile.display_name}
              allowIntroductions={Boolean(profile.allow_introductions)}
              isSeeded={isSeeded}
              viewerPhotoId={viewerPhotoId || null}
              targetPhotoId={targetPhotoId}
              plusActive={viewerPlusActive}
              variant="meet"
            />
          ) : (
            <ProfileDetailActions
              targetUserId={profile.user_id}
              displayName={profile.display_name}
              isSeeded={isSeeded}
              viewerPhotoId={viewerPhotoId || null}
              targetPhotoId={targetPhotoId}
              onDismiss={closeExpanded}
            />
          )}
        </div>
      </section>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <section
        className={`${styles.discoverCard} ${polish.card} ${immersiveVariant ? polish.swipeCard : ""} ${meetVariant ? polish.meetCard : ""}`}
        onPointerDown={meetVariant ? (event) => {
          if (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,[data-no-swipe]")) return;
          detailGestureRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        } : undefined}
        onPointerUp={meetVariant ? (event) => {
          const start = detailGestureRef.current;
          detailGestureRef.current = null;
          if (!start || start.pointerId !== event.pointerId) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (dx < -72 && Math.abs(dx) > Math.abs(dy) * 1.35) openExpanded();
        } : undefined}
        onPointerCancel={meetVariant ? () => { detailGestureRef.current = null; } : undefined}
      >
        <div className={`${styles.photo} ${polish.photo}`}>
          {photos.length ? (
            <DiscoverPhotoCarousel
              key={profile.user_id}
              photos={photos}
              displayName={profile.display_name}
              preloadNext={meetVariant ? priorityPhoto : showActions}
              priority={priorityPhoto}
              variant={immersiveVariant ? "immersive" : "card"}
              activeIndex={showActions ? photoIndex : undefined}
              onIndexChange={showActions ? setPhotoIndex : undefined}
            />
          ) : <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>}
          {immersiveVariant && safetyControl ? <div className={polish.swipeSafety}>{safetyControl}</div> : null}
        </div>
        {immersiveVariant ? (
          meetVariant ? (
            <div className={`${polish.swipeOverlay} ${polish.meetOverlay}`}>
              <div className={polish.meetIdentity}>
                <h2>
                  <span>{profile.display_name}, {profile.age}</span>
                  {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
                  {isPlus ? <PlusMemberBadge size={19} /> : null}
                </h2>
                <LocationLine profile={profile} className={polish.swipeLocation} />
              </div>

              {profile.bio ? (
                <div className={polish.meetBio}>
                  <p>{profile.bio}</p>
                </div>
              ) : null}

              {profile.dating_intention ? (
                <div className={polish.meetIntent}>
                  <Heart size={17} fill="currentColor" />
                  <span>Looking for {formatIntention(profile.dating_intention)?.toLowerCase()}</span>
                </div>
              ) : null}

              {showActions && !expanded ? (
                <div className={polish.meetFooter}>
                  <button
                    type="button"
                    className={polish.meetViewProfile}
                    onClick={openExpanded}
                    aria-label={`View ${profile.display_name}'s full profile`}
                  >
                    <Eye size={18} strokeWidth={2} />
                    <span>View profile</span>
                    <ChevronRight size={16} strokeWidth={2.2} />
                  </button>

                  <DiscoverActions
                    key={profile.user_id}
                    targetUserId={profile.user_id}
                    displayName={profile.display_name}
                    allowIntroductions={Boolean(profile.allow_introductions)}
                    isSeeded={isSeeded}
                    viewerPhotoId={viewerPhotoId || null}
                    targetPhotoId={targetPhotoId}
                    plusActive={viewerPlusActive}
                    variant="meet"
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <div className={polish.swipeOverlay}>
              <div className={polish.swipeIdentityRow}>
                <div className={polish.swipeIdentityCopy}>
                  <h2>
                    <span>{profile.display_name}, {profile.age}</span>
                    {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
                    {isPlus ? <PlusMemberBadge size={19} /> : null}
                  </h2>
                  <LocationLine profile={profile} className={polish.swipeLocation} />
                  {showActions ? (
                    <button
                      type="button"
                      className={polish.swipeViewProfile}
                      onClick={openExpanded}
                      aria-label={`View ${profile.display_name}'s full profile`}
                    >
                      View profile <ChevronUp size={14} strokeWidth={2.2} />
                    </button>
                  ) : null}
                </div>

                {profile.dating_intention ? (
                  <div className={polish.swipeIntentOrb}>
                    <Heart size={18} fill="currentColor" />
                    <span>Looking for</span>
                    <strong>{formatIntention(profile.dating_intention)}</strong>
                  </div>
                ) : null}
              </div>

              {profile.bio ? (
                <div className={polish.swipeBioBlock}>
                  <span aria-hidden="true" />
                  <p>{profile.bio}</p>
                </div>
              ) : null}

              {interestLabels.length ? (
                <div className={polish.swipeTags}>
                  {interestLabels.slice(0, 3).map((item) => <span key={item}>{item}</span>)}
                </div>
              ) : null}

              {showActions && !expanded ? (
                <DiscoverActions
                  key={profile.user_id}
                  targetUserId={profile.user_id}
                  displayName={profile.display_name}
                  allowIntroductions={Boolean(profile.allow_introductions)}
                  isSeeded={isSeeded}
                  viewerPhotoId={viewerPhotoId || null}
                  targetPhotoId={targetPhotoId}
                  plusActive={viewerPlusActive}
                  variant="swipe"
                />
              ) : null}
            </div>
          )
        ) : (
          <div className={`${styles.details} ${polish.details}`}>
            <div className={`${styles.identity} ${polish.identity}`}>
              <div>
                <h2 style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <span>{profile.display_name}, {profile.age}</span>
                  {isVerified ? <OfficialBadge size={20} title={isSeeded ? "Verified example profile" : "Verified profile"} /> : null}
                  {isPlus ? <PlusMemberBadge size={19} /> : null}
                </h2>
                <LocationLine profile={profile} className={`${styles.locationLine} ${polish.location}`} />
                {showActions ? (
                  <button
                    type="button"
                    className={sheet.openButton}
                    onClick={openExpanded}
                    aria-label={`View ${profile.display_name}'s full profile`}
                  >
                    View profile <ChevronUp size={14} strokeWidth={2.2} />
                  </button>
                ) : null}
              </div>
              {safetyControl ? <div className={polish.safety}>{safetyControl}</div> : null}
            </div>
            {profile.dating_intention ? <div className={`${styles.prompt} ${polish.intent}`}><Heart size={15} fill="currentColor" /><strong>{formatIntention(profile.dating_intention)}</strong></div> : null}
            {profile.bio ? <p className={`${styles.bio} ${polish.bio}`}>{profile.bio}</p> : null}
            {interestLabels.length ? <div className={`${styles.tags} ${polish.tags}`}>{interestLabels.map((item) => <span key={item}>{item}</span>)}</div> : null}
            {profile.sharedInterests > 0 ? <p className={`${styles.sharedNote} ${polish.shared}`}>{profile.sharedInterests} shared interest{profile.sharedInterests === 1 ? "" : "s"}</p> : null}
            {profile.prompt_key && profile.prompt_answer ? <div className={`${styles.profilePrompt} ${polish.profilePrompt}`}><small>{PROFILE_PROMPT_LABELS[profile.prompt_key] || profile.prompt_key}</small><p>{profile.prompt_answer}</p></div> : null}
            {showActions && !expanded ? <DiscoverActions key={profile.user_id} targetUserId={profile.user_id} displayName={profile.display_name} allowIntroductions={Boolean(profile.allow_introductions)} isSeeded={isSeeded} viewerPhotoId={viewerPhotoId || null} targetPhotoId={targetPhotoId} plusActive={viewerPlusActive} /> : null}
          </div>
        )}
      </section>
      {fullProfile}
    </>
  );
}
