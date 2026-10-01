import type { CloudflareEnv } from "@/lib/cloudflare";
import { getCurrentUserProfileData, splitStoredList } from "@/lib/services/current-user-profile";

type Session = { user: { id: string; name: string; email: string; emailVerified: boolean; image?: string | null } };

export async function getCurrentUserResponse(env: CloudflareEnv, session: Session) {
  const { profile, prompts, photos, plusStatus, structured } =
    await getCurrentUserProfileData(env, session.user.id);

  const interestIds = splitStoredList(profile?.interest_ids);
  const interestLabels = splitStoredList(profile?.interest_labels);
  const interests = interestIds.map((id, index) => ({
    id,
    label: interestLabels[index] || id,
  }));
  const preferences = await env.DB.prepare("SELECT min_age, max_age, max_distance_km FROM dating_preferences WHERE user_id = ?")
    .bind(session.user.id).first<{ min_age: number; max_age: number; max_distance_km: number }>();

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      emailVerified: session.user.emailVerified,
      image: session.user.image || null,
    },
    onboarding: {
      complete: Boolean(profile?.profile_completed_at),
      completedAt: profile?.profile_completed_at || null,
    },
    profile: profile
      ? {
          displayName: profile.display_name,
          dateOfBirth: profile.date_of_birth,
          city: profile.city,
          countryCode: profile.country_code,
          latitude: profile.latitude,
          longitude: profile.longitude,
          bio: profile.bio,
          preferences: preferences ? { minAge: preferences.min_age, maxAge: preferences.max_age, maxDistanceKm: preferences.max_distance_km } : null,
          datingIntention: profile.dating_intention,
          primaryPhotoId: profile.photo_id,
          photoVisibility: profile.visibility || "public",
          interests,
          prompts: prompts.map((prompt) => ({
            promptKey: prompt.prompt_key,
            answer: prompt.answer,
          })),
          photos: photos.map((photo) => ({
            id: photo.id,
            visibility: photo.visibility,
            isPrimary: Boolean(photo.is_primary),
            position: photo.position,
            url: `/api/photos/${photo.id}`,
          })),
          settings: {
            isDiscoverable: Boolean(profile.is_discoverable),
            showDistance: Boolean(profile.show_distance),
            allowIntroductions: Boolean(profile.allow_introductions),
            incognitoMode: Boolean(profile.incognito_mode),
          },
          structured: structured
            ? {
                datingIntentions: splitStoredList(structured.dating_intentions),
                relationshipStyles: splitStoredList(structured.relationship_styles),
                orientation: structured.orientation,
                orientationCustom: structured.orientation_custom,
                showOrientation: Boolean(structured.show_orientation),
                showZodiac: structured.show_zodiac !== 0,
                drinking: structured.drinking,
                smoking: structured.smoking,
                activityLevel: structured.activity_level,
                pets: splitStoredList(structured.pets),
                childrenStatus: structured.children_status,
                familyPlans: structured.family_plans,
                languages: splitStoredList(structured.languages),
                customLanguage: structured.custom_language,
                datingPrivacy: structured.dating_privacy,
              }
            : null,
        }
      : null,
    plus: plusStatus,
  };
}
