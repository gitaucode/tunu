import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import SafetyMenu from "../safety-menu";
import PhotoAccessButton from "./photo-access-button";
import styles from "../social.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function matchDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export default async function MatchesPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [privatePhotoCount, matches] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM profile_photos WHERE user_id = ? AND visibility = 'approval_required'")
      .bind(session.user.id)
      .first<{ count: number }>(),
    env.DB.prepare(`
      SELECT
        m.id AS match_id,
        c.id AS conversation_id,
        p.user_id,
        p.display_name,
        p.date_of_birth,
        p.city,
        p.bio,
        pp.id AS photo_id,
        m.created_at,
        CASE WHEN pa.viewer_user_id IS NOT NULL THEN 1 ELSE 0 END AS has_photo_access,
        (
          SELECT GROUP_CONCAT(i.label, '||')
          FROM profile_interests pi
          JOIN interests i ON i.id = pi.interest_id
          WHERE pi.user_id = p.user_id
        ) AS interest_labels
      FROM matches m
      JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
      JOIN users u ON u.id = p.user_id
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      LEFT JOIN conversations c ON c.match_id = m.id
      LEFT JOIN photo_access pa ON pa.owner_user_id = ? AND pa.viewer_user_id = p.user_id AND pa.revoked_at IS NULL
      WHERE m.unmatched_at IS NULL
        AND u.status = 'active'
        AND (m.user_a_id = ? OR m.user_b_id = ?)
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
             OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
        )
      ORDER BY m.created_at DESC
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<{
      match_id: string;
      conversation_id: string | null;
      user_id: string;
      display_name: string;
      date_of_birth: string;
      city: string | null;
      bio: string;
      photo_id: string | null;
      created_at: number;
      has_photo_access: number;
      interest_labels: string | null;
    }>(),
  ]);

  const hasApprovalPhotos = Number(privatePhotoCount?.count || 0) > 0;

  return (
    <main className={styles.page}>
      <header className={styles.headerRow}>
        <div>
          <span className={styles.eyebrow}>MATCHES</span>
          <h1>You both said yes.</h1>
          <p>Start a conversation when it feels right.</p>
        </div>
        {matches.results.length ? <span className={styles.pageCount}>{matches.results.length} match{matches.results.length === 1 ? "" : "es"}</span> : null}
      </header>

      {matches.results.length ? (
        <section className={styles.peopleGrid}>
          {matches.results.map((match) => {
            const interests = match.interest_labels ? match.interest_labels.split("||").slice(0, 3) : [];
            const profileHref = `/app/member/${encodeURIComponent(match.user_id)}?from=matches`;
            return (
              <article className={styles.personCard} key={match.match_id}>
                <Link className={styles.personPhoto} href={profileHref} aria-label={`View ${match.display_name}'s profile`}>
                  {match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt={`${match.display_name}'s profile`} /> : <span>{match.display_name.charAt(0)}</span>}
                  <span className={styles.matchBadge}>Matched {matchDate(match.created_at)}</span>
                </Link>
                <div className={styles.personBody}>
                  <div className={styles.personIdentity}>
                    <div>
                      <Link href={profileHref} className={styles.personNameLink}><h2>{match.display_name}, {getAge(match.date_of_birth)}</h2></Link>
                      <p className={styles.location}>{match.city || "Violet member"}</p>
                    </div>
                    <SafetyMenu
                      targetUserId={match.user_id}
                      displayName={match.display_name}
                      conversationId={match.conversation_id}
                      allowUnmatch
                      returnTo="/app/matches"
                    />
                  </div>
                  {match.bio ? <p className={styles.excerpt}>{match.bio}</p> : null}
                  {interests.length ? <div className={styles.socialTags}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div> : null}
                  {hasApprovalPhotos ? <PhotoAccessButton userId={match.user_id} initialAllowed={Boolean(match.has_photo_access)} /> : null}
                  <div className={styles.cardActions}>
                    <Link className={styles.primary} href={match.conversation_id ? `/app/messages?conversation=${match.conversation_id}` : "/app/messages"}>Message</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className={styles.empty}>
          <span>✳</span>
          <h2>No matches yet.</h2>
          <p>When you and another woman show interest in each other, the match will appear here.</p>
          <Link href="/app/discover" className={styles.emptyAction}>Go to Discover</Link>
        </section>
      )}
    </main>
  );
}
