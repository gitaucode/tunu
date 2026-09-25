import { getAuth } from "@/lib/auth";
import { apiV1Error, apiV1Success } from "@/lib/api-v1";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectRestrictedAccount } from "@/lib/request-security";
import {
  getCurrentUserProfileData,
  splitStoredList,
} from "@/lib/services/current-user-profile";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return apiV1Error("UNAUTHORIZED", "Authentication is required.", 401);
  }

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) {
    return apiV1Error(
      "ACCOUNT_RESTRICTED",
      "This account is not active.",
      403,
    );
  }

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
