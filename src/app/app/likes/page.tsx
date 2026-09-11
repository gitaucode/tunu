import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import LikeBackButton from "./like-back-button";
import styles from "../social.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

export default async function LikesPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const likes = await env.DB.prepare(`
    SELECT
      l.sender_id,
      p.display_name,
      p.date_of_birth,
      p.city,
      pp.id AS photo_id
    FROM likes l
    JOIN profiles p ON p.user_id = l.sender_id
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE l.recipient_id = ?
      AND NOT EXISTS (
        SELECT 1 FROM likes mine
        WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id
      )
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
           OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
      )
    ORDER BY l.created_at DESC
  `).bind(session.user.id, session.user.id, session.user.id, session.user.id).all<{
    sender_id: string;
    display_name: string;
    date_of_birth: string;
    city: string | null;
    photo_id: string | null;
  }>();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>LIKES</span>
        <h1>Women who noticed you.</h1>
        <p>Like someone back to create a match.</p>
      </header>

      {likes.results.length ? (
        <section className={styles.grid}>
          {likes.results.map((person) => (
            <article className={styles.card} key={person.sender_id}>
              <div className={styles.photo}>
                {person.photo_id ? <img src={`/api/photos/${person.photo_id}`} alt={`${person.display_name}'s profile`} /> : person.display_name.charAt(0)}
              </div>
              <div className={styles.body}>
                <h2>{person.display_name}, {getAge(person.date_of_birth)}</h2>
                <p>{person.city || "Violet member"}</p>
                <div className={styles.actions}><LikeBackButton userId={person.sender_id} /></div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className={styles.empty}>
          <span>✳</span>
          <h2>No new likes yet.</h2>
          <p>When someone likes your profile, she&apos;ll appear here.</p>
        </section>
      )}
    </main>
  );
}
