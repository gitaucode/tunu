import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import SafetyMenu from "../safety-menu";
import PhotoAccessButton from "./photo-access-button";
import styles from "./matches.module.css";

function relativeTime(timestamp: number | null) {
  if (!timestamp) return "New";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - timestamp);
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(timestamp * 1000).toLocaleDateString([], { month: "short", day: "numeric" });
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
        pp.id AS photo_id,
        m.created_at,
        CASE WHEN pa.viewer_user_id IS NOT NULL THEN 1 ELSE 0 END AS has_photo_access,
        (
          SELECT msg.body
          FROM messages msg
          WHERE msg.conversation_id = c.id AND msg.deleted_at IS NULL
          ORDER BY msg.created_at DESC
          LIMIT 1
        ) AS last_message,
        (
          SELECT msg.created_at
          FROM messages msg
          WHERE msg.conversation_id = c.id AND msg.deleted_at IS NULL
          ORDER BY msg.created_at DESC
          LIMIT 1
        ) AS last_message_at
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
      ORDER BY COALESCE(c.last_message_at, m.created_at) DESC
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<{
      match_id: string;
      conversation_id: string | null;
      user_id: string;
      display_name: string;
      photo_id: string | null;
      created_at: number;
      has_photo_access: number;
      last_message: string | null;
      last_message_at: number | null;
    }>(),
  ]);

  const hasApprovalPhotos = Number(privatePhotoCount?.count || 0) > 0;
  const stories = matches.results.slice(0, 8);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <div>
            <div className={styles.titleLine}>
              <h1>Matches</h1>
              {matches.results.length ? <span>{matches.results.length}</span> : null}
            </div>
            <p>It&apos;s a match! Start a conversation.</p>
          </div>
          <Link href="/app/likes" className={styles.activityLink}>Likes &amp; activity</Link>
        </div>
      </header>

      {matches.results.length ? (
        <>
          <section className={styles.storyStrip} aria-label="Recent matches">
            <Link href="/app/swipe" className={styles.newMatch} aria-label="Find someone new"><span>+</span><small>Swipe</small></Link>
            {stories.map((match) => (
              <Link key={match.match_id} href={`/app/member/${encodeURIComponent(match.user_id)}?from=matches`} className={styles.story}>
                <span className={styles.storyPhoto}>{match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt="" /> : match.display_name.charAt(0)}</span>
                <small>{match.display_name}</small>
              </Link>
            ))}
          </section>

          <section className={styles.list} aria-label="Your matches">
            {matches.results.map((match) => {
              const destination = match.conversation_id ? `/app/messages?conversation=${match.conversation_id}` : `/app/member/${encodeURIComponent(match.user_id)}?from=matches`;
              return (
                <article className={styles.row} key={match.match_id}>
                  <Link className={styles.rowMain} href={destination}>
                    <span className={styles.avatar}>{match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt="" /> : match.display_name.charAt(0)}</span>
                    <span className={styles.copy}>
                      <span className={styles.name}>{match.display_name}</span>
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
          <span>✳</span>
          <h2>No matches yet.</h2>
          <p>When you and another woman show interest in each other, the match will appear here.</p>
          <Link href="/app/swipe">Start swiping</Link>
        </section>
      )}
    </main>
  );
}
