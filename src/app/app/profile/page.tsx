import Link from "next/link";
import { redirect } from "next/navigation";
import { Camera, LockKeyhole } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import PlusMemberBadge from "@/components/plus-member-badge";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import { DATING_INTENTION_OPTIONS, labelFor } from "@/lib/profile-attributes";
import { AboutEditor, IncognitoToggle, InterestsEditor, PhotoPrivacyEditor, SettingToggle } from "./profile-controls";
import LocationControl from "./location-control";
import PhotoManager from "./photo-manager";
import PromptsEditor from "./prompts-editor";
import StructuredProfileEditor from "./structured-profile-editor";
import styles from "./profile.module.css";
import qualityStyles from "./profile-quality.module.css";

function getAge(dateOfBirth: string) {
  const today = new Date();
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function formatIntention(value: string | null) {
  return value ? labelFor(DATING_INTENTION_OPTIONS, value) : "Not specified";
}

function countryName(code: string | null) {
  if (!code) return null;
  const names: Record<string, string> = { KE: "Kenya", UG: "Uganda", TZ: "Tanzania", RW: "Rwanda", ZA: "South Africa", GB: "United Kingdom", US: "United States", CA: "Canada" };
  return names[code] || code;
}

export default async function ProfilePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, prompts, photos, plusStatus, structured] = await Promise.all([
    env.DB.prepare(`
      SELECT
        p.display_name,
        p.date_of_birth,
        p.city,
        p.country_code,
        p.latitude,
        p.longitude,
        p.bio,
        p.dating_intention,
        p.is_discoverable,
        p.show_distance,
        COALESCE((SELECT us.allow_introductions FROM user_settings us WHERE us.user_id = p.user_id), 0) AS allow_introductions,
        COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) AS incognito_mode,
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
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id = ?
      LIMIT 1
    `).bind(session.user.id).first<{
      display_name: string;
      date_of_birth: string;
      city: string | null;
      country_code: string | null;
      latitude: number | null;
      longitude: number | null;
      bio: string;
      dating_intention: string | null;
      is_discoverable: number;
      show_distance: number;
      allow_introductions: number;
      incognito_mode: number;
      photo_id: string | null;
      visibility: "public" | "after_match" | "approval_required" | null;
      interest_ids: string | null;
      interest_labels: string | null;
    }>(),
    env.DB.prepare(`
      SELECT prompt_key, answer
      FROM profile_prompts
      WHERE user_id = ?
      ORDER BY position ASC
      LIMIT 3
    `).bind(session.user.id).all<{ prompt_key: string; answer: string }>(),
    env.DB.prepare(`
      SELECT id, visibility, is_primary, position
      FROM profile_photos
      WHERE user_id = ?
      ORDER BY position ASC, created_at ASC
    `).bind(session.user.id).all<{
      id: string;
      visibility: "public" | "after_match" | "approval_required";
      is_primary: number;
      position: number;
    }>(),
    getTunuPlusStatus(env, session.user.id),
    env.DB.prepare(`
      SELECT pa.orientation, pa.orientation_custom, pa.show_orientation, pa.show_zodiac,
        pa.drinking, pa.smoking, pa.activity_level, pa.children_status, pa.family_plans,
        (SELECT GROUP_CONCAT(pdi.intention, '||') FROM profile_dating_intentions pdi WHERE pdi.user_id = pa.user_id ORDER BY pdi.position) AS dating_intentions,
        (SELECT GROUP_CONCAT(prs.relationship_style, '||') FROM profile_relationship_styles prs WHERE prs.user_id = pa.user_id) AS relationship_styles,
        (SELECT GROUP_CONCAT(pp.pet_preference, '||') FROM profile_pets pp WHERE pp.user_id = pa.user_id) AS pets,
        (SELECT GROUP_CONCAT(pl.language, '||') FROM profile_languages pl WHERE pl.user_id = pa.user_id) AS languages,
        (SELECT pl.custom_label FROM profile_languages pl WHERE pl.user_id = pa.user_id AND pl.language = 'other' LIMIT 1) AS custom_language,
        (SELECT psp.dating_privacy FROM profile_sensitive_preferences psp WHERE psp.user_id = pa.user_id) AS dating_privacy
      FROM profile_attributes pa WHERE pa.user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      orientation: string | null; orientation_custom: string | null; show_orientation: number; show_zodiac: number;
      drinking: string | null; smoking: string | null; activity_level: string | null; children_status: string | null;
      family_plans: string | null; dating_intentions: string | null; relationship_styles: string | null;
      pets: string | null; languages: string | null; custom_language: string | null; dating_privacy: string | null;
    }>(),
  ]);

  if (!profile) return <main className={styles.page}><section className={styles.empty}>Your TUNU profile has not been created yet.</section></main>;

  const interests = profile.interest_labels ? profile.interest_labels.split("||") : [];
  const interestIds = profile.interest_ids ? profile.interest_ids.split("||") : [];
  const visibility = profile.visibility || "public";
  const location = [profile.city, countryName(profile.country_code)].filter(Boolean).join(", ");
  const hasDistanceLocation = profile.latitude != null && profile.longitude != null;
  const isPrivatePreview = visibility !== "public";
  const datingIntentions = structured?.dating_intentions?.split("||").filter(Boolean) || (profile.dating_intention ? [profile.dating_intention] : []);
  const intentionSummary = datingIntentions.map((value) => labelFor(DATING_INTENTION_OPTIONS, value)).join(" · ") || "Not specified";
  const privacyMessage = visibility === "after_match"
    ? "Your photos stay blurred until you both show interest."
    : visibility === "approval_required"
      ? "Your photos stay blurred until you approve access."
      : null;
  const firstPrompt = prompts.results[0];
  const qualityChecks = [
    { done: photos.results.length >= 3, weight: 25, label: "Show more than one side of you", detail: "Add at least three clear, recent photos.", href: "/app/profile/photos" },
    { done: profile.bio.trim().length >= 80, weight: 20, label: "Make your bio easier to respond to", detail: "Aim for 80+ characters with one specific detail someone can ask about.", href: "#about" },
    { done: Boolean(profile.dating_intention), weight: 15, label: "Say what you want", detail: "A clear dating intention helps the right people act confidently.", href: "#dating" },
    { done: interests.length >= 5, weight: 15, label: "Add a little more common ground", detail: "Choose at least five interests to create natural openings.", href: "#interests" },
    { done: prompts.results.length >= 2 && prompts.results.some((prompt) => prompt.answer.trim().length >= 30), weight: 15, label: "Give people a conversation hook", detail: "Answer two prompts, with at least one specific answer.", href: "#prompts" },
    { done: Boolean(profile.city), weight: 5, label: "Add your city", detail: "Location makes discovery feel relevant.", href: "#about" },
    { done: hasDistanceLocation, weight: 5, label: "Improve nearby matching", detail: "Add private device location for accurate distance filters.", href: "#privacy" },
  ];
  const completion = qualityChecks.reduce((score, check) => score + (check.done ? check.weight : 0), 0);
  const nextQualitySteps = qualityChecks.filter((check) => !check.done).slice(0, 3);
  const strengthLabel = completion >= 85 ? "Strong" : completion >= 60 ? "Taking shape" : "Getting started";

  return (
    <main className={styles.page}>
      <section className={styles.profileHero}>
        <div className={styles.heroPhoto}>
          {profile.photo_id ? <img src={`/api/photos/${profile.photo_id}`} alt="" style={{ objectFit: "cover", objectPosition: "center center" }} /> : <span>{profile.display_name.charAt(0)}</span>}
          <Link href="/app/profile/photos" className={styles.cameraBadge} aria-label="Manage profile photos"><Camera size={15} strokeWidth={1.8} /></Link>
        </div>
        <div className={styles.heroCopy}>
          <span className={styles.completion}>{completion}% profile strength</span>
          <h1>{profile.display_name}.</h1>
          <p>{nextQualitySteps.length ? "Give someone enough personality and intent to start a real conversation." : "Your profile gives people plenty to notice and respond to."}</p>
        </div>
      </section>

      <section className={qualityStyles.coach} aria-labelledby="profile-strength-heading">
        <div className={qualityStyles.coachHeading}>
          <div><span>PROFILE STRENGTH</span><h2 id="profile-strength-heading">{strengthLabel} · {completion}%</h2></div>
          <p>Strong profiles make it easier for someone to move from noticing you to saying hello.</p>
        </div>
        {nextQualitySteps.length ? (
          <div className={qualityStyles.nextSteps}>
            {nextQualitySteps.map((step) => (
              <Link href={step.href} key={step.label}>
                <span>{step.label}</span>
                <small>{step.detail}</small>
              </Link>
            ))}
          </div>
        ) : <p className={qualityStyles.ready}>Your profile is ready to do its job. Keep it current as your interests and intentions change.</p>}
      </section>

      <nav className={styles.sectionNav} aria-label="Profile sections">
        <Link href="/app/profile/photos">Photos</Link>
        <a href="#about">About</a>
        <a href="#interests">Interests</a>
        <a href="#prompts">Prompts</a>
      </nav>

      <div className={styles.workspace}>
        <div className={styles.sections}>
          <section id="photos" className={`${styles.sectionCard} ${styles.photosCard}`} style={{ position: "relative" }}>
            <div className={styles.sectionHeading} style={{ justifyContent: "flex-start", alignItems: "flex-end", gap: 8, paddingRight: 76 }}>
              <div><span className={styles.sectionKicker}>PHOTOS</span><h2>Your photos</h2></div>
              <span className={styles.count} style={{ marginBottom: 1 }}>{photos.results.length}/6</span>
            </div>
            <PhotoManager photos={photos.results} />
          </section>

          <section id="about" className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>ABOUT YOU</span><h2>The essentials</h2></div>
              <AboutEditor displayName={profile.display_name} city={profile.city || ""} bio={profile.bio} />
            </div>
            <div className={styles.detailGrid}>
              <div><small>DISPLAY NAME</small><strong>{profile.display_name}</strong></div>
              <div><small>LOCATION</small><strong>{location}</strong></div>
            </div>
            <div className={styles.bioBlock}><small>BIO</small><p>{profile.bio}</p></div>
          </section>

          <section id="interests" className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>INTERESTS</span><h2>Things you&apos;re into</h2></div>
              <div className={styles.headingActions}><span className={styles.count}>{interests.length} selected</span><InterestsEditor initialIds={interestIds} /></div>
            </div>
            <div className={styles.tags}>{interests.map((interest) => <span key={interest}>{interest}</span>)}</div>
          </section>

          <section id="prompts" className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>PROMPTS</span><h2>A little more personality</h2></div>
              <PromptsEditor initialPrompts={prompts.results} />
            </div>
            {prompts.results.length ? (
              <div className={styles.promptList}>
                {prompts.results.map((prompt) => (
                  <div key={prompt.prompt_key}><small>{PROFILE_PROMPT_LABELS[prompt.prompt_key] || prompt.prompt_key}</small><p>{prompt.answer}</p></div>
                ))}
              </div>
            ) : <p className={styles.promptEmpty}>Add one or two short prompts to give someone an easier way to start a conversation.</p>}
          </section>

          <section id="dating" className={styles.sectionCard}>
            <div className={styles.sectionHeading}>
              <div><span className={styles.sectionKicker}>PROFILE &amp; COMPATIBILITY</span><h2>How you date</h2></div>
              <StructuredProfileEditor initialData={{
                datingIntentions,
                relationshipStyles: structured?.relationship_styles?.split("||").filter(Boolean) || [],
                orientation: structured?.orientation || "",
                orientationCustom: structured?.orientation_custom || "",
                showOrientation: Boolean(structured?.show_orientation),
                showZodiac: structured?.show_zodiac !== 0,
                drinking: structured?.drinking || "",
                smoking: structured?.smoking || "",
                activityLevel: structured?.activity_level || "",
                pets: structured?.pets?.split("||").filter(Boolean) || [],
                childrenStatus: structured?.children_status || "",
                familyPlans: structured?.family_plans || "",
                languages: structured?.languages?.split("||").filter(Boolean) || [],
                customLanguage: structured?.custom_language || "",
                datingPrivacy: structured?.dating_privacy || "",
              }} />
            </div>
            <div className={styles.intentionCard}>
              <span>✦</span>
              <div><strong>{intentionSummary}</strong><p>{location || "Add your location"} · Lifestyle, identity and privacy preferences are saved separately.</p></div>
            </div>
          </section>

          <section id="privacy" className={styles.sectionCard}>
            <div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>PRIVACY & SAFETY</span><h2>Control your experience</h2></div></div>
            <div className={styles.settingRows}>
              <div><div><strong>Appear in Discover</strong><span>Allow other women to find your profile.</span></div><SettingToggle field="isDiscoverable" initialValue={Boolean(profile.is_discoverable)} label="Appear in Discover" /></div>
              <div><div><strong>Incognito mode</strong><span>{plusStatus.active ? "Only women you like can discover your profile while this is on." : "TUNU+ lets you stay hidden until you choose someone first."}</span></div><IncognitoToggle initialValue={Boolean(profile.incognito_mode)} plusActive={plusStatus.active} /></div>
              <div><div><strong>Open to introductions</strong><span>Let women send one TUNU-written introduction before matching.</span></div><SettingToggle field="allowIntroductions" initialValue={Boolean(profile.allow_introductions)} label="Open to introductions" /></div>
              <div><div><strong>Photo visibility</strong><span>{visibility === "public" ? "Everyone you appear to in Discover can see your photos." : privacyMessage}</span></div><PhotoPrivacyEditor initialValue={visibility} /></div>
              <div><div><strong>Distance matching</strong><span>{hasDistanceLocation ? "Your private location is available for distance filters." : "Add a private device location to use real distance filters."}</span></div><LocationControl hasLocation={hasDistanceLocation} /></div>
              <div><div><strong>Show distance</strong><span>Show an approximate distance on your profile when distance is available.</span></div><SettingToggle field="showDistance" initialValue={Boolean(profile.show_distance)} label="Show distance" /></div>
            </div>
          </section>
        </div>

        <aside id="profile-preview" className={styles.previewColumn}>
          <div className={styles.previewLabel}><span>YOUR FIRST IMPRESSION</span><p>Before matching</p></div>
          <article className={styles.previewCard}>
            <div className={`${styles.previewPhoto} ${isPrivatePreview ? styles.previewPhotoPrivate : ""}`}>
              {profile.photo_id ? <img src={`/api/photos/${profile.photo_id}`} alt="" style={{ objectFit: "cover", objectPosition: "center center" }} /> : null}
              {isPrivatePreview ? (
                <div className={styles.privateOverlay}>
                  <div className={styles.lockMark}><LockKeyhole size={22} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" /></div>
                  <strong>{visibility === "after_match" ? "Photos revealed after mutual interest" : "Photos shared with approval"}</strong>
                  <p>{privacyMessage}</p>
                </div>
              ) : null}
            </div>
            <div className={styles.previewBody}>
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>{profile.display_name}, {getAge(profile.date_of_birth)}{plusStatus.active ? <PlusMemberBadge size={18} /> : null}</h2>
              <p className={styles.previewLocation}>{location}</p>
              <p className={styles.previewBio}>{profile.bio}</p>
              <div className={styles.previewTags}>{interests.slice(0, 5).map((interest) => <span key={interest}>{interest}</span>)}</div>
              {firstPrompt ? <div className={styles.previewPrompt}><small>{PROFILE_PROMPT_LABELS[firstPrompt.prompt_key] || firstPrompt.prompt_key}</small><p>{firstPrompt.answer}</p></div> : null}
              <div className={styles.previewIntent}><small>LOOKING FOR</small><strong>{formatIntention(profile.dating_intention)}</strong></div>
            </div>
          </article>
        </aside>
      </div>
    </main>
  );
}
