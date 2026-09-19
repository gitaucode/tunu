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
    edit?: string | string[];
    continue?: string | string[];
    resume?: string | string[];
  }>;
}) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [profile, preferences, interests, prompt, productSettings] = await Promise.all([
    env.DB.prepare(`
      SELECT display_name, date_of_birth, city, country_code, latitude, longitude,
        bio, dating_intention, profile_completed_at
      FROM profiles WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      display_name: string;
      date_of_birth: string;
      city: string | null;
      country_code: string | null;
      latitude: number | null;
      longitude: number | null;
      bio: string;
      dating_intention: string | null;
      profile_completed_at: number | null;
    }>(),
    env.DB.prepare(`
      SELECT min_age, max_age, max_distance_km
      FROM dating_preferences WHERE user_id = ? LIMIT 1
    `).bind(session.user.id).first<{
      min_age: number;
      max_age: number;
      max_distance_km: number;
    }>(),
    env.DB.prepare("SELECT interest_id FROM profile_interests WHERE user_id = ? ORDER BY interest_id")
      .bind(session.user.id)
      .all<{ interest_id: string }>(),
    env.DB.prepare(`
      SELECT answer FROM profile_prompts
      WHERE user_id = ? ORDER BY position ASC LIMIT 1
    `).bind(session.user.id).first<{ answer: string }>(),
    getProductSettings(env.DB),
  ]);

  const params = await searchParams;
  const edit = params.edit === "1";
  const continueSetup = params.continue === "1";
  const resumeRequested = params.resume === "1";

  if (resumeRequested && !edit && !continueSetup) {
    return (
      <ResumeHandoff
        userId={session.user.id}
        fallbackName={profile?.display_name || session.user.name || ""}
        email={session.user.email}
        continueHref={profile ? "/onboarding/photos" : "/onboarding?continue=1"}
        profileReady={Boolean(profile)}
      />
    );
  }

  if (profile && !edit) redirect("/onboarding/photos");

  const initialData: ProfileFormInitialData | undefined = profile ? {
    displayName: profile.display_name,
    dateOfBirth: profile.date_of_birth,
    city: profile.city || "",
    countryCode: profile.country_code || "KE",
    coords: profile.latitude !== null && profile.longitude !== null
      ? { latitude: profile.latitude, longitude: profile.longitude }
      : null,
    bio: profile.bio,
    datingIntention: profile.dating_intention || productSettings.onboardingDefaultIntention,
    minAge: preferences?.min_age ?? productSettings.onboardingDefaultMinAge,
    maxAge: preferences?.max_age ?? productSettings.onboardingDefaultMaxAge,
    maxDistanceKm: preferences?.max_distance_km ?? productSettings.onboardingDefaultDistanceKm,
    interests: (interests.results || []).map((item) => item.interest_id),
    promptAnswer: prompt?.answer || "",
  } : undefined;

  return (
    <main className={styles.onboardingPage}>
      <ProfileForm userId={session.user.id} initialName={session.user.name || ""} initialData={initialData} productSettings={productSettings} />
    </main>
  );
}
