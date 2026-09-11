import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import ProfileEditor from "./profile-editor";
import styles from "./profile.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function formatIntention(value: string | null) {
  const labels: Record<string, string> = {
    long_term: "Long-term relationship",
    dating: "Dating and seeing where it goes",
    casual: "Something casual",
    friendship: "Friendship first",
  };
  return value ? labels[value] || value.replaceAll("_", " ") : "Not specified";
}

export default async function ProfilePage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const profile = await env.DB.prepare(`
    SELECT
      p.display_name,
      p.date_of_birth,
      p.city,
      p.country_code,
      p.bio,
      p.dating_intention,
      pp.id AS photo_id,
      pp.visibility,
      (
        SELECT GROUP_CONCAT(i.id, '||')
        FROM profile_interests pi
        JOIN interests i ON i.id = pi.interest_id
        WHERE pi.user_id = p.user_id
      ) AS interest_ids,
      (
        SELECT GROUP_CONCAT(i.label, '||')
        FROM profile_interests pi
        JOIN interests i ON i.id = pi.interest_id
        WHERE pi.user_id = p.user_id
      ) AS interest_labels
    FROM profiles p
    LEFT JOIN profile_photos pp
      ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE p.user_id = ?
    LIMIT 1
  `)
    .bind(session.user.id)
    .first<{
      display_name: string;
      date_of_birth: string;
      city: string | null;
      country_code: string | null;
      bio: string;
      dating_intention: string | null;
      photo_id: string | null;
      visibility: "public" | "after_match" | "approval_required" | null;
      interest_ids: string | null;
      interest_labels: string | null;
    }>();

  if (!profile) {
    return <main className={styles.page}><section className={styles.empty}>Your Violet profile has not been created yet.</section></main>;
  }

  const interests = profile.interest_labels ? profile.interest_labels.split("||") : [];
  const interestIds = profile.interest_ids ? profile.interest_ids.split("||") : [];
  const visibility = profile.visibility || "public";
  const privacyLabel = visibility === "after_match"
    ? "Visible after a match"
    : visibility === "approval_required"
      ? "Private until approved"
      : "Public";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>YOUR PROFILE</span>
          <h1>This is how you appear on Violet.</h1>
        </div>
        <ProfileEditor
          initialBio={profile.bio}
          initialIntention={profile.dating_intention || "dating"}
          initialInterestIds={interestIds}
          initialVisibility={visibility}
        />
      </header>

      <article className={styles.card}>
        <div className={styles.photo}>
          {profile.photo_id ? <img src={`/api/photos/${profile.photo_id}`} alt={`${profile.display_name}'s profile`} /> : null}
          <span className={styles.badge}>{privacyLabel}</span>
        </div>

        <div className={styles.content}>
          <div className={styles.identity}>
            <div>
              <h2>{profile.display_name}, {getAge(profile.date_of_birth)}</h2>
              <p>{[profile.city, profile.country_code].filter(Boolean).join(" · ")}</p>
            </div>
          </div>

          {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
          {interests.length ? <div className={styles.tags}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div> : null}

          <div className={styles.meta}>
            <div><small>LOOKING FOR</small><strong>{formatIntention(profile.dating_intention)}</strong></div>
            <div><small>PHOTO PRIVACY</small><strong>{privacyLabel}</strong></div>
          </div>
        </div>
      </article>
    </main>
  );
}
