import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import OfficialBadge from "@/components/official-badge";
import PlusMemberBadge from "@/components/plus-member-badge";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import { DATING_INTENTION_OPTIONS, labelFor, zodiacDisplay } from "@/lib/profile-attributes";
import SafetyMenu from "../../safety-menu";
import LikeBackButton from "../../likes/like-back-button";
import WithdrawInterestButton from "../../likes/withdraw-interest-button";
import MemberPhotoCarousel from "./member-photo-carousel";
import styles from "./member.module.css";

type PageParams = Promise<{ userId: string }>;
type SearchParams = Promise<{ from?: string }>;

type ProfileRow = {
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
  is_verified: number;
  is_plus: number;
  incognito_mode: number;
};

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

function formatIntention(value: string | null) {
  if (!value) return null;
  return labelFor(DATING_INTENTION_OPTIONS, value);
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

function backDestination(from: string | undefined) {
  if (from === "matches") return { href: "/app/matches", label: "Back to matches" };
  if (from === "interests-outgoing") return { href: "/app/likes?tab=outgoing", label: "Back to interests" };
  return { href: "/app/likes?tab=incoming", label: "Back to interests" };
}

export default async function MemberProfilePage({ params, searchParams }: { params: PageParams; searchParams: SearchParams }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const { userId } = await params;
  if (!userId || userId === session.user.id) redirect("/app/profile");

  const env = await getCloudflareEnv();
  const [profile, photos, prompts, interests, viewer, viewerInterests, viewerPhoto, viewerLike, targetLike, match] = await Promise.all([
    env.DB.prepare(`
      SELECT p.user_id, p.display_name, p.date_of_birth, p.city, p.country_code, p.latitude, p.longitude,
              p.show_distance, p.bio, p.dating_intention, p.is_verified,
              (SELECT CASE WHEN pa.orientation = 'self_describe' THEN pa.orientation_custom ELSE pa.orientation END FROM profile_attributes pa WHERE pa.user_id = p.user_id AND pa.show_orientation = 1) AS public_orientation,
              (SELECT pa.zodiac_sign FROM profile_attributes pa WHERE pa.user_id = p.user_id AND pa.show_zodiac = 1) AS public_zodiac,
             CASE WHEN EXISTS (
               SELECT 1 FROM tunu_plus_entitlements tpe
               WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
             ) THEN 1 ELSE 0 END AS is_plus,
             COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) AS incognito_mode
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
        AND p.profile_completed_at IS NOT NULL
        AND u.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
             OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
        )
      LIMIT 1
    `).bind(userId, session.user.id, session.user.id).first<ProfileRow>(),
    env.DB.prepare(`
      SELECT id, visibility
      FROM profile_photos
      WHERE user_id = ?
      ORDER BY is_primary DESC, position ASC, created_at ASC
      LIMIT 6
    `).bind(userId).all<{ id: string; visibility: "public" | "after_match" | "approval_required" }>(),
    env.DB.prepare(`
      SELECT prompt_key, answer
      FROM profile_prompts
      WHERE user_id = ?
      ORDER BY position ASC
      LIMIT 3
    `).bind(userId).all<{ prompt_key: string; answer: string }>(),
    env.DB.prepare(`
      SELECT i.id, i.label
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      WHERE pi.user_id = ?
      ORDER BY i.label ASC
    `).bind(userId).all<{ id: string; label: string }>(),
    env.DB.prepare("SELECT latitude, longitude FROM profiles WHERE user_id = ? LIMIT 1")
      .bind(session.user.id)
      .first<{ latitude: number | null; longitude: number | null }>(),
    env.DB.prepare("SELECT interest_id FROM profile_interests WHERE user_id = ?")
      .bind(session.user.id)
      .all<{ interest_id: string }>(),
    env.DB.prepare("SELECT id FROM profile_photos WHERE user_id = ? AND is_primary = 1 LIMIT 1")
      .bind(session.user.id)
      .first<{ id: string }>(),
    env.DB.prepare("SELECT 1 AS yes FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1")
      .bind(session.user.id, userId)
      .first<{ yes: number }>(),
    env.DB.prepare("SELECT 1 AS yes FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1")
      .bind(userId, session.user.id)
      .first<{ yes: number }>(),
    env.DB.prepare(`
      SELECT m.id, c.id AS conversation_id
      FROM matches m
      LEFT JOIN conversations c ON c.match_id = m.id
      WHERE m.unmatched_at IS NULL
        AND ((m.user_a_id = ? AND m.user_b_id = ?) OR (m.user_a_id = ? AND m.user_b_id = ?))
      LIMIT 1
    `).bind(session.user.id, userId, userId, session.user.id).first<{ id: string; conversation_id: string | null }>(),
  ]);

  if (!profile) notFound();

  const isMatched = Boolean(match);
  const isIncoming = !isMatched && Boolean(targetLike) && !viewerLike;
  const isOutgoing = !isMatched && Boolean(viewerLike) && !targetLike;

  if (!isMatched && !isIncoming && !isOutgoing) notFound();
  if (profile.is_plus && profile.incognito_mode && !isMatched && !isIncoming) notFound();

  const myInterestIds = new Set(viewerInterests.results.map((item) => item.interest_id));
  const sharedCount = interests.results.filter((item) => myInterestIds.has(item.id)).length;
  const location = [profile.city, countryName(profile.country_code)].filter(Boolean).join(", ");
  const distance = profile.show_distance && viewer?.latitude != null && viewer.longitude != null && profile.latitude != null && profile.longitude != null
    ? distanceKm(viewer.latitude, viewer.longitude, profile.latitude, profile.longitude)
    : null;
  const distanceLabel = distance == null ? null : distance < 1 ? "Less than 1 km away" : `${Math.round(distance)} km away`;
  const primaryPhotoId = photos.results[0]?.id || null;
  const intention = formatIntention(profile.dating_intention);
  const back = backDestination((await searchParams).from);

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link href={back.href} className={styles.back}>
          <ArrowLeft size={16} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
          {back.label}
        </Link>
        <SafetyMenu
          targetUserId={profile.user_id}
          displayName={profile.display_name}
          conversationId={match?.conversation_id || null}
          allowUnmatch={isMatched}
          returnTo={isMatched ? "/app/matches" : back.href}
        />
      </div>

      <article className={styles.layout}>
        <div className={styles.photoColumn}>
          <MemberPhotoCarousel photos={photos.results} displayName={profile.display_name} />
        </div>

        <div className={styles.content}>
          <div className={styles.identity}>
            <div>
              <h1 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span>{profile.display_name}, {getAge(profile.date_of_birth)}</span>
                {profile.is_verified ? <OfficialBadge size={21} title="Verified profile" /> : null}
                {profile.is_plus ? <PlusMemberBadge size={20} /> : null}
              </h1>
              <p className={styles.meta}>{location || "TUNU member"}{distanceLabel ? ` · ${distanceLabel}` : ""}</p>
            </div>
          </div>

          {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}

          {profile.public_orientation || profile.public_zodiac ? (
            <section className={styles.section}>
              <span className={styles.sectionLabel}>PROFILE</span>
              <div className={styles.tags}>
                {profile.public_orientation ? <span className={styles.tag}>{profile.public_orientation.replaceAll("_", " ")}</span> : null}
                {profile.public_zodiac ? <span className={styles.tag}>{zodiacDisplay(profile.public_zodiac)}</span> : null}
              </div>
            </section>
          ) : null}

          {interests.results.length ? (
            <section className={styles.section}>
              <span className={styles.sectionLabel}>INTERESTS</span>
              <div className={styles.tags}>
                {interests.results.map((interest) => (
                  <span key={interest.id} className={myInterestIds.has(interest.id) ? styles.tagShared : styles.tag}>{interest.label}</span>
                ))}
              </div>
              {sharedCount ? <p className={styles.sharedNote}>{sharedCount} shared interest{sharedCount === 1 ? "" : "s"}</p> : null}
            </section>
          ) : null}

          {prompts.results.length ? (
            <section className={styles.section}>
              <span className={styles.sectionLabel}>A LITTLE MORE ABOUT HER</span>
              <div className={styles.prompts}>
                {prompts.results.map((prompt) => (
                  <div className={styles.prompt} key={prompt.prompt_key}>
                    <small>{PROFILE_PROMPT_LABELS[prompt.prompt_key] || prompt.prompt_key}</small>
                    <p>{prompt.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {intention ? (
            <section className={styles.section}>
              <span className={styles.sectionLabel}>LOOKING FOR</span>
              <div className={styles.looking}><span className={styles.lookingMark}>✦</span><strong>{intention}</strong></div>
            </section>
          ) : null}

          <div className={styles.actions}>
            {isIncoming ? (
              <>
                <LikeBackButton
                  userId={profile.user_id}
                  displayName={profile.display_name}
                  viewerPhotoId={viewerPhoto?.id || null}
                  otherPhotoId={primaryPhotoId}
                  afterPassHref={back.href}
                  matchContinueHref="/app/matches"
                  matchContinueLabel="View match"
                />
                <p className={styles.context}>{profile.display_name} is interested in you. Showing interest back creates a match.</p>
              </>
            ) : isOutgoing ? (
              <>
                <WithdrawInterestButton userId={profile.user_id} displayName={profile.display_name} afterWithdrawHref={back.href} />
                <p className={styles.context}>Your interest is still pending. You can withdraw it any time before you match.</p>
              </>
            ) : isMatched ? (
              <>
                <Link className={styles.message} href={match?.conversation_id ? `/app/messages?conversation=${match.conversation_id}` : "/app/messages"}>
                  <MessageCircle size={18} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
                  Message {profile.display_name}
                </Link>
                <p className={styles.context}>You matched. Start the conversation whenever it feels right.</p>
              </>
            ) : null}
          </div>
        </div>
      </article>
    </main>
  );
}
