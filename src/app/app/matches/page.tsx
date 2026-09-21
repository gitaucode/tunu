import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Heart, Inbox, Send } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import { INTRODUCTION_TEMPLATES, type IntroductionTemplateKey } from "@/lib/introductions";
import PlusMemberBadge from "@/components/plus-member-badge";
import PlusNudge from "../plus-nudge";
import SafetyMenu from "../safety-menu";
import LikeBackButton from "../likes/like-back-button";
import WithdrawInterestButton from "../likes/withdraw-interest-button";
import PhotoAccessButton from "./photo-access-button";
import social from "../social.module.css";
import likesStyles from "../likes/likes.module.css";
import styles from "./matches.module.css";

type Tab = "matches" | "likes" | "sent";

type MatchRow = {
  match_id: string;
  conversation_id: string | null;
  user_id: string;
  display_name: string;
  photo_id: string | null;
  created_at: number;
  has_photo_access: number;
  last_message: string | null;
  last_message_at: number | null;
  is_plus: number;
};

type InterestRow = {
  user_id: string;
  display_name: string;
  date_of_birth: string;
  city: string | null;
  photo_id: string | null;
  visibility: "public" | "after_match" | "approval_required" | null;
  created_at: number;
  is_plus: number;
  introduction_template_key: string | null;
};

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function relativeTime(timestamp: number | null) {
  if (!timestamp) return "New";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - timestamp);
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(timestamp * 1000).toLocaleDateString([], { month: "short", day: "numeric" });
}

function sentLabel(createdAt: number) {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - createdAt);
  if (seconds < 3600) return "Sent recently";
  if (seconds < 86400) return `Sent ${Math.max(1, Math.floor(seconds / 3600))}h ago`;
  const days = Math.floor(seconds / 86400);
  if (days < 7) return `Sent ${days}d ago`;
  return `Sent ${new Date(createdAt * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

const INCOMING_LIST_SQL = `
  SELECT l.sender_id AS user_id, p.display_name, p.date_of_birth, p.city,
    pp.id AS photo_id, pp.visibility, l.created_at,
    (SELECT intro.template_key FROM introductions intro WHERE intro.sender_id = l.sender_id AND intro.recipient_id = l.recipient_id LIMIT 1) AS introduction_template_key,
    CASE WHEN EXISTS (
      SELECT 1 FROM tunu_plus_entitlements tpe
      WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
    ) THEN 1 ELSE 0 END AS is_plus
  FROM likes l
  JOIN profiles p ON p.user_id = l.sender_id
  JOIN users u ON u.id = l.sender_id
  LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
  WHERE l.recipient_id = ?
    AND u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM likes mine WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id)
    AND NOT EXISTS (
      SELECT 1 FROM blocks b
      WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
         OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
    )
  ORDER BY l.created_at DESC
`;

const OUTGOING_LIST_SQL = `
  SELECT l.recipient_id AS user_id, p.display_name, p.date_of_birth, p.city,
    pp.id AS photo_id, pp.visibility, l.created_at,
    (SELECT intro.template_key FROM introductions intro WHERE intro.sender_id = l.sender_id AND intro.recipient_id = l.recipient_id LIMIT 1) AS introduction_template_key,
    CASE WHEN EXISTS (
      SELECT 1 FROM tunu_plus_entitlements tpe
      WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
    ) THEN 1 ELSE 0 END AS is_plus
  FROM likes l
  JOIN profiles p ON p.user_id = l.recipient_id
  JOIN users u ON u.id = l.recipient_id
  LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
  WHERE l.sender_id = ?
    AND u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM likes theirs WHERE theirs.sender_id = l.recipient_id AND theirs.recipient_id = l.sender_id)
    AND NOT EXISTS (
      SELECT 1 FROM blocks b
      WHERE (b.blocker_id = ? AND b.blocked_id = l.recipient_id)
         OR (b.blocker_id = l.recipient_id AND b.blocked_id = ?)
    )
    AND (
      COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
      OR NOT EXISTS (
        SELECT 1 FROM tunu_plus_entitlements tpe
        WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
      )
      OR EXISTS (
        SELECT 1 FROM likes incognito_like
        WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = l.sender_id
      )
    )
  ORDER BY l.created_at DESC
`;

export default async function MatchesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const params = await searchParams;
  const activeTab: Tab = params.tab === "likes" || params.tab === "sent" ? params.tab : "matches";
  const env = await getCloudflareEnv();

  const [matchCountRow, incomingCountRow, outgoingCountRow, plusStatus] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM matches m
      JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
      JOIN users u ON u.id = p.user_id
      WHERE m.unmatched_at IS NULL AND u.status = 'active'
        AND (m.user_a_id = ? OR m.user_b_id = ?)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
             OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
        )
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM likes l
      JOIN users u ON u.id = l.sender_id
      WHERE l.recipient_id = ? AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM likes mine WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
             OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
        )
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM likes l
      JOIN users u ON u.id = l.recipient_id
      JOIN profiles p ON p.user_id = l.recipient_id
      WHERE l.sender_id = ? AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM likes theirs WHERE theirs.sender_id = l.recipient_id AND theirs.recipient_id = l.sender_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = l.recipient_id)
             OR (b.blocker_id = l.recipient_id AND b.blocked_id = ?)
        )
        AND (
          COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
          OR NOT EXISTS (
            SELECT 1 FROM tunu_plus_entitlements tpe
            WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
          )
          OR EXISTS (
            SELECT 1 FROM likes incognito_like
            WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = l.sender_id
          )
        )
    `).bind(session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    getTunuPlusStatus(env, session.user.id),
  ]);

  const matchCount = Number(matchCountRow?.count || 0);
  const incomingCount = Number(incomingCountRow?.count || 0);
  const outgoingCount = Number(outgoingCountRow?.count || 0);

  let matches: MatchRow[] = [];
  let people: InterestRow[] = [];
  let hasApprovalPhotos = false;
  let viewerPhotoId: string | null = null;

  if (activeTab === "matches") {
    const [privatePhotoCount, matchRows] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS count FROM profile_photos WHERE user_id = ? AND visibility = 'approval_required'")
        .bind(session.user.id).first<{ count: number }>(),
      env.DB.prepare(`
        SELECT m.id AS match_id, c.id AS conversation_id, p.user_id, p.display_name,
          pp.id AS photo_id, m.created_at,
          CASE WHEN EXISTS (
            SELECT 1 FROM tunu_plus_entitlements tpe
            WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
          ) THEN 1 ELSE 0 END AS is_plus,
          CASE WHEN pa.viewer_user_id IS NOT NULL THEN 1 ELSE 0 END AS has_photo_access,
          (SELECT msg.body FROM messages msg WHERE msg.conversation_id = c.id AND msg.deleted_at IS NULL ORDER BY msg.created_at DESC LIMIT 1) AS last_message,
          (SELECT msg.created_at FROM messages msg WHERE msg.conversation_id = c.id AND msg.deleted_at IS NULL ORDER BY msg.created_at DESC LIMIT 1) AS last_message_at
        FROM matches m
        JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
        JOIN users u ON u.id = p.user_id
        LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
        LEFT JOIN conversations c ON c.match_id = m.id
        LEFT JOIN photo_access pa ON pa.owner_user_id = ? AND pa.viewer_user_id = p.user_id AND pa.revoked_at IS NULL
        WHERE m.unmatched_at IS NULL AND u.status = 'active'
          AND (m.user_a_id = ? OR m.user_b_id = ?)
          AND NOT EXISTS (
            SELECT 1 FROM blocks b
            WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
               OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
          )
        ORDER BY COALESCE(c.last_message_at, m.created_at) DESC
      `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<MatchRow>(),
    ]);
    matches = matchRows.results;
    hasApprovalPhotos = Number(privatePhotoCount?.count || 0) > 0;
  } else if (activeTab === "likes" && plusStatus.active) {
    const [peopleRows, viewerPhoto] = await Promise.all([
      env.DB.prepare(INCOMING_LIST_SQL).bind(session.user.id, session.user.id, session.user.id, session.user.id).all<InterestRow>(),
      env.DB.prepare("SELECT id FROM profile_photos WHERE user_id = ? AND is_primary = 1 LIMIT 1").bind(session.user.id).first<{ id: string }>(),
    ]);
    people = peopleRows.results;
    viewerPhotoId = viewerPhoto?.id || null;
  } else if (activeTab === "sent") {
    const peopleRows = await env.DB.prepare(OUTGOING_LIST_SQL).bind(session.user.id, session.user.id, session.user.id).all<InterestRow>();
    people = peopleRows.results;
  }

  const stories = matches.slice(0, 8);
  const EmptyIcon = activeTab === "sent" ? Send : activeTab === "likes" ? Inbox : Heart;
  const emptyIconClass = activeTab === "sent" ? styles.emptySent : activeTab === "likes" ? styles.emptyLikes : styles.emptyMatches;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Matches</h1>
      </header>

      <nav className={styles.tabs} aria-label="Match activity">
        <Link href="/app/matches" className={activeTab === "matches" ? styles.tabActive : styles.tab}>
          Matches <span>{matchCount}</span>
        </Link>
        <Link href="/app/matches?tab=likes" className={activeTab === "likes" ? styles.tabActive : styles.tab}>
          Likes you <span>{incomingCount}</span>
        </Link>
        <Link href="/app/matches?tab=sent" className={activeTab === "sent" ? styles.tabActive : styles.tab}>
          Sent <span>{outgoingCount}</span>
        </Link>
      </nav>

      {activeTab === "matches" ? (
        matches.length ? (
          <>
            <section className={styles.storyStrip} aria-label="Recent matches">
              <Link href="/app/meet" className={styles.newMatch} aria-label="Find someone new"><span>+</span><small>Meet</small></Link>
              {stories.map((match) => (
                <Link key={match.match_id} href={`/app/member/${encodeURIComponent(match.user_id)}?from=matches`} className={styles.story}>
                  <span className={styles.storyPhoto}>{match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt="" /> : match.display_name.charAt(0)}</span>
                  <small>{match.display_name}</small>
                </Link>
              ))}
            </section>

            <section className={styles.list} aria-label="Your matches">
              {matches.map((match) => {
                const destination = match.conversation_id ? `/app/messages?conversation=${match.conversation_id}` : `/app/member/${encodeURIComponent(match.user_id)}?from=matches`;
                return (
                  <article className={styles.row} key={match.match_id}>
                    <Link className={styles.rowMain} href={destination}>
                      <span className={styles.avatar}>{match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt="" /> : match.display_name.charAt(0)}</span>
                      <span className={styles.copy}>
                        <span className={styles.name} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>{match.display_name}{match.is_plus ? <PlusMemberBadge size={15} /> : null}</span>
                        <span className={styles.preview}>{match.last_message || "You matched. Say hello."}</span>
                      </span>
                      <span className={styles.meta}>{relativeTime(match.last_message_at || match.created_at)}</span>
                      <ChevronRight className={styles.chevron} size={16} strokeWidth={1.7} aria-hidden="true" />
                    </Link>
                    <div className={styles.rowTools}>
                      <SafetyMenu targetUserId={match.user_id} displayName={match.display_name} conversationId={match.conversation_id} allowUnmatch returnTo="/app/matches" />
                      {hasApprovalPhotos ? <PhotoAccessButton userId={match.user_id} initialAllowed={Boolean(match.has_photo_access)} /> : null}
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        ) : (
          <section className={styles.empty}>
            <div className={`${styles.emptyIcon} ${emptyIconClass}`}><EmptyIcon size={31} strokeWidth={1.7} aria-hidden="true" /></div>
            <h2>No matches yet.</h2>
            <p>When you both like each other, the match will appear here.</p>
            <Link href="/app/meet">Meet someone new</Link>
          </section>
        )
      ) : activeTab === "likes" && !plusStatus.active ? (
        <PlusNudge
          variant="gate"
          title={incomingCount ? `${incomingCount} ${incomingCount === 1 ? "woman likes" : "women like"} you` : "See who likes you"}
          description={incomingCount ? "Their profiles are waiting here. Unlock TUNU+ to see who already showed interest and decide who you want to meet." : "With TUNU+, people who like you appear here before you match."}
          cta="Unlock with TUNU+"
        />
      ) : people.length ? (
        <section className={social.peopleGrid}>
          {people.map((person) => {
            const profileHref = `/app/member/${encodeURIComponent(person.user_id)}?from=${activeTab === "likes" ? "interests-incoming" : "interests-outgoing"}`;
            const templateKey = person.introduction_template_key as IntroductionTemplateKey | null;
            const introduction = templateKey && templateKey in INTRODUCTION_TEMPLATES
              ? INTRODUCTION_TEMPLATES[templateKey]
              : null;
            return (
              <article className={`${social.personCard} ${likesStyles.interestCard}`} key={person.user_id}>
                <Link className={`${social.personPhoto} ${likesStyles.interestPhoto}`} href={profileHref} aria-label={`View ${person.display_name}'s profile`}>
                  {person.photo_id ? <img src={`/api/photos/${person.photo_id}`} alt={`${person.display_name}'s profile`} /> : <span>{person.display_name.charAt(0)}</span>}
                  {person.visibility && person.visibility !== "public" ? <span className={social.privateBadge}>Private photo</span> : null}
                </Link>
                <div className={`${social.personBody} ${likesStyles.interestBody}`}>
                  <div className={social.personIdentity}>
                    <div>
                      <Link href={profileHref} className={social.personNameLink}><h2 style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{person.display_name}, {getAge(person.date_of_birth)}{person.is_plus ? <PlusMemberBadge size={17} /> : null}</h2></Link>
                      <p className={social.location}>{person.city || "TUNU member"}</p>
                    </div>
                    <SafetyMenu targetUserId={person.user_id} displayName={person.display_name} />
                  </div>
                  {activeTab === "sent" ? <p className={likesStyles.sentMeta}>{sentLabel(person.created_at)}</p> : null}
                  {introduction ? (
                    <div className={likesStyles.introNote}>
                      <span>{activeTab === "likes" ? "INTRODUCTION" : "YOUR INTRODUCTION"}</span>
                      <p>“{introduction}”</p>
                    </div>
                  ) : null}
                  <div className={`${social.cardActions} ${likesStyles.interestActions}`}>
                    {activeTab === "likes"
                      ? <LikeBackButton userId={person.user_id} displayName={person.display_name} viewerPhotoId={viewerPhotoId} otherPhotoId={person.photo_id} />
                      : <WithdrawInterestButton userId={person.user_id} displayName={person.display_name} />}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className={styles.empty}>
          <div className={`${styles.emptyIcon} ${emptyIconClass}`}><EmptyIcon size={31} strokeWidth={1.7} aria-hidden="true" /></div>
          {activeTab === "likes" ? (
            <><h2>No new likes.</h2><p>People who like you will appear here immediately.</p></>
          ) : (
            <><h2>No pending likes.</h2><p>People you like before matching will appear here, with a direct withdraw action.</p></>
          )}
          <Link href="/app/meet">Go to Meet</Link>
        </section>
      )}
    </main>
  );
}
