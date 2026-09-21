import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getProductSettings } from "@/lib/product-settings";
import ProfileForm, { type ProfileFormInitialData } from "./profile-form";
import ResumeHandoff from "./resume-handoff";
import styles from "./onboarding.module.css";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{
    basics?: string | string[];
    edit?: string | string[];
    continue?: string | string[];
    resume?: string | string[];
  }>;
}) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, attributes, preferences, interests, intentions, relationshipStyles, pets, languages, privacy, prompts, photos, productSettings] = await Promise.all([
    env.DB.prepare(`
      SELECT display_name, date_of_birth, city, country_code, latitude, longitude, bio, profile_completed_at
      FROM profiles WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      display_name: string; date_of_birth: string; city: string | null; country_code: string | null;
      latitude: number | null; longitude: number | null; bio: string; profile_completed_at: number | null;
    }>(),
    env.DB.prepare(`
      SELECT orientation, orientation_custom, show_orientation, show_zodiac, drinking, smoking,
        activity_level, children_status, family_plans
      FROM profile_attributes WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      orientation: string | null; orientation_custom: string | null; show_orientation: number; show_zodiac: number;
      drinking: string | null; smoking: string | null; activity_level: string | null;
      children_status: string | null; family_plans: string | null;
    }>(),
    env.DB.prepare("SELECT min_age, max_age, max_distance_km FROM dating_preferences WHERE user_id = ? LIMIT 1")
      .bind(session.user.id).first<{ min_age: number; max_age: number; max_distance_km: number }>(),
    env.DB.prepare("SELECT interest_id FROM profile_interests WHERE user_id = ? ORDER BY interest_id")
      .bind(session.user.id).all<{ interest_id: string }>(),
    env.DB.prepare("SELECT intention FROM profile_dating_intentions WHERE user_id = ? ORDER BY position")
      .bind(session.user.id).all<{ intention: string }>(),
    env.DB.prepare("SELECT relationship_style FROM profile_relationship_styles WHERE user_id = ? ORDER BY relationship_style")
      .bind(session.user.id).all<{ relationship_style: string }>(),
    env.DB.prepare("SELECT pet_preference FROM profile_pets WHERE user_id = ? ORDER BY pet_preference")
      .bind(session.user.id).all<{ pet_preference: string }>(),
    env.DB.prepare("SELECT language, custom_label FROM profile_languages WHERE user_id = ? ORDER BY language")
      .bind(session.user.id).all<{ language: string; custom_label: string | null }>(),
    env.DB.prepare("SELECT dating_privacy FROM profile_sensitive_preferences WHERE user_id = ? LIMIT 1")
      .bind(session.user.id).first<{ dating_privacy: string }>(),
    env.DB.prepare("SELECT prompt_key, answer FROM profile_prompts WHERE user_id = ? ORDER BY position LIMIT 2")
      .bind(session.user.id).all<{ prompt_key: string; answer: string }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM profile_photos WHERE user_id = ?")
      .bind(session.user.id).first<{ count: number }>(),
    getProductSettings(env.DB),
  ]);

  const params = await searchParams;
  const showBasics = params.basics === "1" || params.edit === "1";
  const resumeRequested = params.resume === "1";
  const photoCount = Number(photos?.count || 0);

  if (resumeRequested) {
    const completedCount = !profile ? 0
      : photoCount < 2 ? 1
        : !(intentions.results || []).length || !(relationshipStyles.results || []).length || !attributes?.orientation ? 2
          : (interests.results || []).length < 5 || (prompts.results || []).length < 2 ? 3
            : !attributes?.drinking || !attributes.smoking || !attributes.activity_level || !privacy?.dating_privacy ? 4
              : 5;
    return (
      <ResumeHandoff
        userId={session.user.id}
        fallbackName={profile?.display_name || session.user.name || ""}
        email={session.user.email}
        continueHref={!profile ? "/onboarding?basics=1" : photoCount < 2 ? "/onboarding/photos" : "/onboarding?continue=1"}
        completedCount={completedCount}
      />
    );
  }

  if (profile?.profile_completed_at) redirect("/app/meet");
  if (profile && photoCount < 2 && !showBasics) redirect("/onboarding/photos");

  const languageRows = languages.results || [];
  const initialData: ProfileFormInitialData | undefined = profile ? {
    displayName: profile.display_name,
    dateOfBirth: profile.date_of_birth,
    showZodiac: attributes?.show_zodiac !== 0,
    city: profile.city || "",
    countryCode: profile.country_code || "",
    regionCode: "",
    coords: profile.latitude !== null && profile.longitude !== null ? { latitude: profile.latitude, longitude: profile.longitude } : null,
    minAge: preferences?.min_age ?? productSettings.onboardingDefaultMinAge,
    maxAge: preferences?.max_age ?? productSettings.onboardingDefaultMaxAge,
    maxDistanceKm: preferences?.max_distance_km ?? productSettings.onboardingDefaultDistanceKm,
    datingIntentions: (intentions.results || []).map((row) => row.intention),
    relationshipStyles: (relationshipStyles.results || []).map((row) => row.relationship_style),
    orientation: attributes?.orientation || "",
    orientationCustom: attributes?.orientation_custom || "",
    showOrientation: Boolean(attributes?.show_orientation),
    interests: (interests.results || []).map((row) => row.interest_id),
    prompts: (prompts.results || []).length === 2
      ? (prompts.results || []).map((row) => ({ promptKey: row.prompt_key, answer: row.answer }))
      : [{ promptKey: "ideal_first_date", answer: "" }, { promptKey: "perfect_sunday", answer: "" }],
    drinking: attributes?.drinking || "",
    smoking: attributes?.smoking || "",
    activityLevel: attributes?.activity_level || "",
    pets: (pets.results || []).map((row) => row.pet_preference),
    childrenStatus: attributes?.children_status || "",
    familyPlans: attributes?.family_plans || "",
    languages: languageRows.map((row) => row.language),
    customLanguage: languageRows.find((row) => row.language === "other")?.custom_label || "",
    datingPrivacy: privacy?.dating_privacy || "",
    bio: profile.bio || "",
  } : undefined;

  return (
    <main className={styles.onboardingPage}>
      <ProfileForm
        userId={session.user.id}
        initialName={session.user.name || ""}
        initialData={initialData}
        productSettings={productSettings}
        phase={!profile || showBasics ? "basics" : "details"}
      />
    </main>
  );
}
