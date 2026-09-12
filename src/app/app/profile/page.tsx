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

function privacyLabel(value: string) {
  if (value === "after_match") return "After a match";
  if (value === "approval_required") return "Private until approved";
  return "Public";
}

function countryName(code: string | null) {
  if (!code) return null;
  const names: Record<string, string> = { KE: "Kenya" };
  return names[code] || code;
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
      p.is_discoverable,
      p.show_distance,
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
      is_discoverable: number;
      show_distance: number;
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
  const location = [profile.city, countryName(profile.country_code)].filter(Boolean).join(", ");
  const isPrivatePreview = visibility !== "public";
  const privacyMessage = visibility === "after_match"
    ? "Your photo stays blurred until you both like each other."
    : visibility === "approval_required"
      ? "Your photo stays blurred until you approve access."
      : null;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>YOUR PROFILE</span>
          <h1>Your profile</h1>
          <p>Keep the details that help someone understand who you are in one place.</p>
        </div>
        <ProfileEditor
          initialBio={profile.bio}
          initialIntention={profile.dating_intention || "dating"}
          initialInterestIds={interestIds}
          initialVisibility={visibility}
          initialDiscoverable={Boolean(profile.is_discoverable)}
          initialShowDistance={Boolean(profile.show_distance)}
        />
      </header>

      <div className={styles.workspace}>
        <div className={styles.sections}>
          <section className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>PHOTOS</span><h2>Your main photo</h2></div>
              <span className={styles.statusPill}>{privacyLabel(visibility)}</span>
            </div>
            <div className={styles.photoRow}>
              <div className={styles.photoThumb}>
                {profile.photo_id ? <img src={`/api/photos/${profile.photo_id}`} alt={`${profile.display_name}'s profile`} /> : <span>{profile.display_name.charAt(0)}</span>}
              </div>
              <div className={styles.photoCopy}>
                <strong>Main profile photo</strong>
                <p>This is the first photo women see when your profile appears in Discover.</p>
                {privacyMessage ? <span>{privacyMessage}</span> : <span>Visible normally in Discover.</span>}
              </div>
            </div>
          </section>

          <section className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>ABOUT YOU</span><h2>The essentials</h2></div>
            </div>
            <div className={styles.detailGrid}>
              <div><small>DISPLAY NAME</small><strong>{profile.display_name}</strong></div>
              <div><small>LOCATION</small><strong>{location}</strong></div>
            </div>
            <div className={styles.bioBlock}>
              <small>BIO</small>
              <p>{profile.bio}</p>
            </div>
          </section>

          <section className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>INTERESTS</span><h2>Things you&apos;re into</h2></div>
              <span className={styles.count}>{interests.length} selected</span>
            </div>
            <div className={styles.tags}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
          </section>

          <section className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>DATING</span><h2>What you&apos;re looking for</h2></div>
            </div>
            <div className={styles.intentionCard}>
              <span>✦</span>
              <div><strong>{formatIntention(profile.dating_intention)}</strong><p>This appears on your profile so expectations are clearer from the start.</p></div>
            </div>
          </section>

          <section className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>PRIVACY</span><h2>Visibility & privacy</h2></div>
            </div>
            <div className={styles.settingRows}>
              <div><div><strong>Appear in Discover</strong><span>Allow other women to find your profile.</span></div><b className={profile.is_discoverable ? styles.on : styles.off}>{profile.is_discoverable ? "On" : "Off"}</b></div>
              <div><div><strong>Show distance</strong><span>Show an approximate distance on your profile.</span></div><b className={profile.show_distance ? styles.on : styles.off}>{profile.show_distance ? "On" : "Off"}</b></div>
              <div><div><strong>Main photo</strong><span>{privacyMessage || "Visible normally in Discover."}</span></div><b className={styles.neutral}>{privacyLabel(visibility)}</b></div>
            </div>
          </section>
        </div>

        <aside id="profile-preview" className={styles.previewColumn}>
          <div className={styles.previewLabel}><span>LIVE PREVIEW</span><p>What another woman sees</p></div>
          <article className={styles.previewCard}>
            <div className={`${styles.previewPhoto} ${isPrivatePreview ? styles.previewPhotoPrivate : ""}`}>
              {profile.photo_id ? <img src={`/api/photos/${profile.photo_id}`} alt="" /> : null}
              {isPrivatePreview ? (
                <div className={styles.privateOverlay}>
                  <div className={styles.lockMark}>⌁</div>
                  <strong>{visibility === "after_match" ? "Photo revealed after a match" : "Photo shared with approval"}</strong>
                  <p>{privacyMessage}</p>
                </div>
              ) : null}
            </div>
            <div className={styles.previewBody}>
              <h2>{profile.display_name}, {getAge(profile.date_of_birth)}</h2>
              <p className={styles.previewLocation}>{location}</p>
              <p className={styles.previewBio}>{profile.bio}</p>
              <div className={styles.previewTags}>{interests.slice(0, 5).map((interest) => <span key={interest}>{interest}</span>)}</div>
              <div className={styles.previewIntent}><small>LOOKING FOR</small><strong>{formatIntention(profile.dating_intention)}</strong></div>
            </div>
          </article>
        </aside>
      </div>
    </main>
  );
}
