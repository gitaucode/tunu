import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { INTRODUCTION_TEMPLATES, type IntroductionTemplateKey } from "@/lib/introductions";
import SafetyMenu from "../safety-menu";
import LikeBackButton from "./like-back-button";
import WithdrawInterestButton from "./withdraw-interest-button";
import styles from "../social.module.css";
import likesStyles from "./likes.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function sentLabel(createdAt: number) {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - createdAt);
  if (seconds < 3600) return "Sent recently";
  if (seconds < 86400) return `Sent ${Math.max(1, Math.floor(seconds / 3600))}h ago`;
  const days = Math.floor(seconds / 86400);
  if (days < 7) return `Sent ${days}d ago`;
  return `Sent ${new Date(createdAt * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

type InterestRow = {
  user_id: string;
  display_name: string;
  date_of_birth: string;
  city: string | null;
  bio: string;
  photo_id: string | null;
  visibility: "public" | "after_match" | "approval_required" | null;
  introduction_template_key: IntroductionTemplateKey | null;
  interest_labels: string | null;
  created_at: number;
};

const INCOMING_LIST_SQL = `
  SELECT
    l.sender_id AS user_id,
    p.display_name,
    p.date_of_birth,
    p.city,
    p.bio,
    pp.id AS photo_id,
    pp.visibility,
    intro.template_key AS introduction_template_key,
    l.created_at,
    (
      SELECT GROUP_CONCAT(i.label, '||')
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      WHERE pi.user_id = p.user_id
    ) AS interest_labels
  FROM likes l
  JOIN profiles p ON p.user_id = l.sender_id
  JOIN users u ON u.id = l.sender_id
  LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
  LEFT JOIN introductions intro ON intro.sender_id = l.sender_id AND intro.recipient_id = l.recipient_id
  WHERE l.recipient_id = ?
    AND u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM likes mine WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id)
    AND NOT EXISTS (SELECT 1 FROM passes ps WHERE ps.sender_id = ? AND ps.recipient_id = l.sender_id)
    AND NOT EXISTS (
      SELECT 1 FROM blocks b
      WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
         OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
    )
  ORDER BY l.created_at DESC
`;

const OUTGOING_LIST_SQL = `
  SELECT
    l.recipient_id AS user_id,
    p.display_name,
    p.date_of_birth,
    p.city,
    p.bio,
    pp.id AS photo_id,
    pp.visibility,
    intro.template_key AS introduction_template_key,
    l.created_at,
    (
      SELECT GROUP_CONCAT(i.label, '||')
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      WHERE pi.user_id = p.user_id
    ) AS interest_labels
  FROM likes l
  JOIN profiles p ON p.user_id = l.recipient_id
  JOIN users u ON u.id = l.recipient_id
  LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
  LEFT JOIN introductions intro ON intro.sender_id = l.sender_id AND intro.recipient_id = l.recipient_id
  WHERE l.sender_id = ?
    AND u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM likes theirs WHERE theirs.sender_id = l.recipient_id AND theirs.recipient_id = l.sender_id)
    AND NOT EXISTS (
      SELECT 1 FROM blocks b
      WHERE (b.blocker_id = ? AND b.blocked_id = l.recipient_id)
         OR (b.blocker_id = l.recipient_id AND b.blocked_id = ?)
    )
  ORDER BY l.created_at DESC
`;

export default async function LikesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const params = await searchParams;
  const activeTab = params.tab === "outgoing" ? "outgoing" : "incoming";
  const env = await getCloudflareEnv();

  const activeList = activeTab === "incoming"
    ? env.DB.prepare(INCOMING_LIST_SQL).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<InterestRow>()
    : env.DB.prepare(OUTGOING_LIST_SQL).bind(session.user.id, session.user.id, session.user.id).all<InterestRow>();

  const [peopleResult, incomingCountRow, outgoingCountRow, viewerPhoto] = await Promise.all([
    activeList,
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM likes l
      JOIN users u ON u.id = l.sender_id
      WHERE l.recipient_id = ? AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM likes mine WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id)
        AND NOT EXISTS (SELECT 1 FROM passes ps WHERE ps.sender_id = ? AND ps.recipient_id = l.sender_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
             OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
        )
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM likes l
      JOIN users u ON u.id = l.recipient_id
      WHERE l.sender_id = ? AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM likes theirs WHERE theirs.sender_id = l.recipient_id AND theirs.recipient_id = l.sender_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = l.recipient_id)
             OR (b.blocker_id = l.recipient_id AND b.blocked_id = ?)
        )
    `).bind(session.user.id, session.user.id, session.user.id).first<{ count: number }>(),
    activeTab === "incoming"
      ? env.DB.prepare("SELECT id FROM profile_photos WHERE user_id = ? AND is_primary = 1 LIMIT 1").bind(session.user.id).first<{ id: string }>()
      : Promise.resolve(null),
  ]);

  const people = peopleResult.results;
  const incomingCount = Number(incomingCountRow?.count || 0);
  const outgoingCount = Number(outgoingCountRow?.count || 0);

  return (
    <main className={styles.page}>
      <header className={styles.headerRow}>
        <div>
          <h1>Interests</h1>
          <p>Women who&apos;ve liked you or shown interest.</p>
        </div>
        {incomingCount ? <span className={styles.pageCount}>{incomingCount} new</span> : null}
      </header>

      <nav className={likesStyles.tabs} aria-label="Interest lists">
        <Link href="/app/likes?tab=incoming" className={activeTab === "incoming" ? likesStyles.tabActive : likesStyles.tab}>
          Interested in you
          {incomingCount ? <span>{incomingCount}</span> : null}
        </Link>
        <Link href="/app/likes?tab=outgoing" className={activeTab === "outgoing" ? likesStyles.tabActive : likesStyles.tab}>
          You&apos;re interested in
          {outgoingCount ? <span>{outgoingCount}</span> : null}
        </Link>
      </nav>

      {people.length ? (
        <section className={styles.peopleGrid}>
          {people.map((person) => {
            const interests = person.interest_labels ? person.interest_labels.split("||").slice(0, 3) : [];
            const introText = person.introduction_template_key ? INTRODUCTION_TEMPLATES[person.introduction_template_key] : null;
            const profileHref = `/app/member/${encodeURIComponent(person.user_id)}?from=${activeTab === "incoming" ? "interests-incoming" : "interests-outgoing"}`;
            return (
              <article className={`${styles.personCard} ${likesStyles.interestCard}`} key={person.user_id}>
                <Link className={`${styles.personPhoto} ${likesStyles.interestPhoto}`} href={profileHref} aria-label={`View ${person.display_name}'s profile`}>
                  {person.photo_id ? <img src={`/api/photos/${person.photo_id}`} alt={`${person.display_name}'s profile`} /> : <span>{person.display_name.charAt(0)}</span>}
                  {person.visibility && person.visibility !== "public" ? <span className={styles.privateBadge}>Private photo</span> : null}
                </Link>
                <div className={`${styles.personBody} ${likesStyles.interestBody}`}>
                  <div className={styles.personIdentity}>
                    <div>
                      <Link href={profileHref} className={styles.personNameLink}><h2>{person.display_name}, {getAge(person.date_of_birth)}</h2></Link>
                      <p className={styles.location}>{person.city || "TUNU member"}</p>
                    </div>
                    <SafetyMenu targetUserId={person.user_id} displayName={person.display_name} />
                  </div>

                  {activeTab === "outgoing" ? <p className={likesStyles.sentMeta}>{sentLabel(person.created_at)}</p> : null}

                  {introText ? (
                    <div className={likesStyles.introNote}>
                      <span>{activeTab === "incoming" ? "INTRODUCTION" : "YOUR INTRODUCTION"}</span>
                      <p>“{introText}”</p>
                      <strong>Sent before matching</strong>
                    </div>
                  ) : null}

                  {person.bio ? <p className={`${styles.excerpt} ${likesStyles.interestExcerpt}`}>{person.bio}</p> : null}
                  {interests.length ? <div className={`${styles.socialTags} ${likesStyles.interestTags}`}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div> : null}

                  <div className={`${styles.cardActions} ${likesStyles.interestActions}`}>
                    {activeTab === "incoming"
                      ? <LikeBackButton userId={person.user_id} displayName={person.display_name} viewerPhotoId={viewerPhoto?.id || null} otherPhotoId={person.photo_id} />
                      : <WithdrawInterestButton userId={person.user_id} displayName={person.display_name} />}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className={styles.empty}>
          <span>✳</span>
          {activeTab === "incoming" ? (
            <>
              <h2>No new interest right now.</h2>
              <p>Keep your profile current and spend some time in Discover. Women who are interested in you will appear here.</p>
            </>
          ) : (
            <>
              <h2>No pending interest.</h2>
              <p>When you show interest in someone and it isn&apos;t mutual yet, you&apos;ll be able to find it here.</p>
            </>
          )}
          <Link href="/app/discover" className={styles.emptyAction}>Go to Discover</Link>
        </section>
      )}
    </main>
  );
}
