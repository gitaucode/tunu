import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import styles from "./discover.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

export default async function DiscoverPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare(`
    SELECT
      p.user_id,
      p.display_name,
      p.date_of_birth,
      p.city,
      p.country_code,
      p.bio,
      p.dating_intention,
      pp.id AS photo_id,
      pp.visibility,
      (
        SELECT GROUP_CONCAT(i.label, '||')
        FROM profile_interests pi
        JOIN interests i ON i.id = pi.interest_id
        WHERE pi.user_id = p.user_id
      ) AS interest_labels
    FROM profiles p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN profile_photos pp
      ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE p.user_id <> ?
      AND p.profile_completed_at IS NOT NULL
      AND p.is_discoverable = 1
      AND u.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
           OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
      )
      AND NOT EXISTS (
        SELECT 1 FROM likes l
        WHERE l.sender_id = ? AND l.recipient_id = p.user_id
      )
      AND NOT EXISTS (
        SELECT 1 FROM passes ps
        WHERE ps.sender_id = ? AND ps.recipient_id = p.user_id
      )
    ORDER BY p.updated_at DESC
    LIMIT 1
  `)
    .bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id)
    .first<{
      user_id: string;
      display_name: string;
      date_of_birth: string;
      city: string | null;
      country_code: string | null;
      bio: string;
      dating_intention: string | null;
      photo_id: string | null;
      visibility: "public" | "after_match" | "approval_required" | null;
      interest_labels: string | null;
    }>();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>DISCOVER</span>
          <h1>Someone worth noticing.</h1>
        </div>
        <button className={styles.filter}>Preferences</button>
      </header>

      {!profile ? (
        <section className={styles.emptyState}>
          <div className={styles.emptyMark}>✳</div>
          <h2>You&apos;re all caught up for now.</h2>
          <p>New profiles that match your preferences will appear here.</p>
        </section>
      ) : (
        <section className={styles.stage}>
          <article className={styles.card}>
            <div className={styles.photo}>
              {profile.photo_id ? (
                <img src={`/api/photos/${profile.photo_id}`} alt={`${profile.display_name}'s profile`} />
              ) : (
                <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>
              )}
              {profile.visibility && profile.visibility !== "public" ? (
                <div className={styles.photoCount}>Private photo</div>
              ) : null}
            </div>
            <div className={styles.content}>
              <div className={styles.identity}>
                <div>
                  <h2>{profile.display_name}, {getAge(profile.date_of_birth)}</h2>
                  <p>{[profile.city, profile.country_code].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
              {profile.interest_labels ? (
                <div className={styles.tags}>
                  {profile.interest_labels.split("||").map((item) => <span key={item}>{item}</span>)}
                </div>
              ) : null}
              {profile.dating_intention ? (
                <div className={styles.prompt}>
                  <small>LOOKING FOR</small>
                  <strong>{profile.dating_intention}</strong>
                </div>
              ) : null}
            </div>
          </article>

          <div className={styles.actions}>
            <button aria-label="Pass" className={styles.pass}>×</button>
            <button aria-label="Like" className={styles.like}>♥</button>
          </div>

          <aside className={styles.privateDemo}>
            <span className={styles.lock}>🔒</span>
            <div><strong>Private Photo Mode</strong><p>Some women choose to reveal their photo only after a match or approval.</p></div>
          </aside>
        </section>
      )}
    </main>
  );
}
