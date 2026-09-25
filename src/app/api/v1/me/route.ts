import { apiV1Success } from "@/lib/api-v1";
import { authenticateApiV1Request } from "@/lib/api-v1-request";
import {
  getCurrentUserProfileData,
  splitStoredList,
} from "@/lib/services/current-user-profile";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;

  const { session, env } = auth;
  const { profile, prompts, photos, plusStatus, structured } =
    await getCurrentUserProfileData(env, session.user.id);

  const interestIds = splitStoredList(profile?.interest_ids);
  const interestLabels = splitStoredList(profile?.interest_labels);
  const interests = interestIds.map((id, index) => ({
    id,
    label: interestLabels[index] || id,
  }));

  return apiV1Success({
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
  });
}
