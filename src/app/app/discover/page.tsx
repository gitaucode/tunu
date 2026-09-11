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

function formatIntention(value: string | null) {
  if (!value) return null;
  const labels: Record<string, string> = {
    long_term: "Long-term relationship",
    dating: "Dating and seeing where it goes",
    casual: "Something casual",
    friendship: "Friendship first",
  };
  return labels[value] || value.replaceAll("_", " ");
}

export default async function DiscoverPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, preferences] = await Promise.all([
    env.DB.prepare(`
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
      }>(),
    env.DB.prepare("SELECT min_age, max_age, max_distance_km FROM dating_preferences WHERE user_id = ?")
      .bind(session.user.id)
      .first<{ min_age: number; max_age: number; max_distance_km: number }>(),
  ]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>DISCOVER</span>
          <h1>Women you might want to know.</h1>
        </div>
        <button className={styles.filter}>Filters</button>
      </header>

      {!profile ? (
        <section className={styles.emptyState}>
          <div className={styles.emptyMark}>✳</div>
          <h2>You&apos;re all caught up for now.</h2>
          <p>New profiles that match your preferences will appear here.</p>
        </section>
      ) : (
        <div className={styles.layout}>
          <section className={styles.discoverCard}>
            <div className={styles.photo}>
              {profile.photo_id ? (
                <img src={`/api/photos/${profile.photo_id}`} alt={`${profile.display_name}'s profile`} />
              ) : (
                <div className={styles.placeholder}>{profile.display_name.charAt(0).toUpperCase()}</div>
              )}
              <div className={styles.photoTop}>
                <span>1 / 1</span>
                {profile.visibility && profile.visibility !== "public" ? <span>Private photo</span> : null}
              </div>
            </div>

            <div className={styles.details}>
              <div className={styles.identity}>
                <div>
                  <h2>{profile.display_name}, {getAge(profile.date_of_birth)}</h2>
                  <p>{[profile.city, profile.country_code].filter(Boolean).join(" · ")}</p>
                </div>
                <button className={styles.more} aria-label="More profile options">•••</button>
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
                  <strong>{formatIntention(profile.dating_intention)}</strong>
                </div>
              ) : null}

              <div className={styles.actions}>
                <button aria-label="Pass" className={styles.pass}>×</button>
                <button aria-label="Like" className={styles.like}>♥</button>
              </div>
            </div>
          </section>

          <aside className={styles.rail}>
            <section className={styles.railCard}>
              <div className={styles.railHeading}>
                <div><span className={styles.railIcon}>⌁</span><strong>Your preferences</strong></div>
                <button>Edit</button>
              </div>
              <p>{preferences ? `Women · ${preferences.min_age}–${preferences.max_age} · ${preferences.max_distance_km} km` : "Your discovery preferences"}</p>
              {preferences ? <div className={styles.preferenceChips}><span>{preferences.min_age}–{preferences.max_age}</span><span>Within {preferences.max_distance_km} km</span></div> : null}
            </section>

            <section className={styles.railCard}>
              <div className={styles.railHeading}><div><span className={styles.railIcon}>🔒</span><strong>Private Photo Mode</strong></div></div>
              <p>Photos can stay hidden until a match or until the owner approves access.</p>
            </section>

            <section className={`${styles.railCard} ${styles.softCard}`}>
              <span className={styles.eyebrow}>A KINDER INTERNET</span>
              <strong>Take your time.</strong>
              <p>Notice the details, trust your boundaries, and like someone when you genuinely want to know more.</p>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
