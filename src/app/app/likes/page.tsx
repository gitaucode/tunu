import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { INTRODUCTION_TEMPLATES, type IntroductionTemplateKey } from "@/lib/introductions";
import SafetyMenu from "../safety-menu";
import LikeBackButton from "./like-back-button";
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
      p.bio,
      pp.id AS photo_id,
      pp.visibility,
      intro.template_key AS introduction_template_key,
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
      AND NOT EXISTS (
        SELECT 1 FROM likes mine
        WHERE mine.sender_id = ? AND mine.recipient_id = l.sender_id
      )
      AND NOT EXISTS (
        SELECT 1 FROM passes ps
        WHERE ps.sender_id = ? AND ps.recipient_id = l.sender_id
      )
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = l.sender_id)
           OR (b.blocker_id = l.sender_id AND b.blocked_id = ?)
      )
    ORDER BY l.created_at DESC
  `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<{
    sender_id: string;
    display_name: string;
    date_of_birth: string;
    city: string | null;
    bio: string;
    photo_id: string | null;
    visibility: "public" | "after_match" | "approval_required" | null;
    introduction_template_key: IntroductionTemplateKey | null;
    interest_labels: string | null;
  }>();

  return (
    <main className={styles.page}>
      <header className={styles.headerRow}>
        <div>
          <span className={styles.eyebrow}>INTEREST</span>
          <h1>Interested in you.</h1>
          <p>Take a closer look. Showing interest back creates a match.</p>
        </div>
        {likes.results.length ? <span className={styles.pageCount}>{likes.results.length} new</span> : null}
      </header>

      {likes.results.length ? (
        <section className={styles.peopleGrid}>
          {likes.results.map((person) => {
            const interests = person.interest_labels ? person.interest_labels.split("||").slice(0, 3) : [];
            const introText = person.introduction_template_key ? INTRODUCTION_TEMPLATES[person.introduction_template_key] : null;
            return (
              <article className={styles.personCard} key={person.sender_id}>
                <div className={styles.personPhoto}>
                  {person.photo_id ? <img src={`/api/photos/${person.photo_id}`} alt={`${person.display_name}'s profile`} /> : <span>{person.display_name.charAt(0)}</span>}
                  {person.visibility && person.visibility !== "public" ? <span className={styles.privateBadge}>Private photo</span> : null}
                </div>
                <div className={styles.personBody}>
                  <div className={styles.personIdentity}>
                    <div>
                      <h2>{person.display_name}, {getAge(person.date_of_birth)}</h2>
                      <p className={styles.location}>{person.city || "Violet member"}</p>
                    </div>
                    <SafetyMenu targetUserId={person.sender_id} displayName={person.display_name} />
                  </div>
                  {introText ? (
                    <div className={likesStyles.introNote}>
                      <span>INTRODUCTION</span>
                      <p>“{introText}”</p>
                      <strong>Violet-written · no free text</strong>
                    </div>
                  ) : null}
                  {person.bio ? <p className={styles.excerpt}>{person.bio}</p> : null}
                  {interests.length ? <div className={styles.socialTags}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div> : null}
                  <div className={styles.cardActions}><LikeBackButton userId={person.sender_id} /></div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className={styles.empty}>
          <span>✳</span>
          <h2>No new interest right now.</h2>
          <p>Keep your profile current and spend some time in Discover. Women who are interested in you will appear here.</p>
          <Link href="/app/discover" className={styles.emptyAction}>Go to Discover</Link>
        </section>
      )}
    </main>
  );
}
