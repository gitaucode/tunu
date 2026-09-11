import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import styles from "../social.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

export default async function MatchesPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const matches = await env.DB.prepare(`
    SELECT
      m.id AS match_id,
      c.id AS conversation_id,
      p.user_id,
      p.display_name,
      p.date_of_birth,
      p.city,
      pp.id AS photo_id,
      m.created_at
    FROM matches m
    JOIN profiles p ON p.user_id = CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    LEFT JOIN conversations c ON c.match_id = m.id
    WHERE m.unmatched_at IS NULL
      AND (m.user_a_id = ? OR m.user_b_id = ?)
    ORDER BY m.created_at DESC
  `).bind(session.user.id, session.user.id, session.user.id).all<{
    match_id: string;
    conversation_id: string | null;
    user_id: string;
    display_name: string;
    date_of_birth: string;
    city: string | null;
    photo_id: string | null;
    created_at: number;
  }>();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>MATCHES</span>
        <h1>You both said yes.</h1>
        <p>Start a conversation whenever you&apos;re ready.</p>
      </header>

      {matches.results.length ? (
        <section className={styles.grid}>
          {matches.results.map((match) => (
            <article className={styles.card} key={match.match_id}>
              <div className={styles.photo}>
                {match.photo_id ? <img src={`/api/photos/${match.photo_id}`} alt={`${match.display_name}'s profile`} /> : match.display_name.charAt(0)}
              </div>
              <div className={styles.body}>
                <h2>{match.display_name}, {getAge(match.date_of_birth)}</h2>
                <p>{match.city || "Violet member"}</p>
                <div className={styles.actions}>
                  <Link className={styles.primary} href={match.conversation_id ? `/app/messages?conversation=${match.conversation_id}` : "/app/messages"}>Message</Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className={styles.empty}>
          <span>✳</span>
          <h2>No matches yet.</h2>
          <p>When you and another woman like each other, the match will appear here.</p>
        </section>
      )}
    </main>
  );
}
