import { z } from "zod";
import type { CloudflareEnv } from "@/lib/cloudflare";
import * as attributes from "@/lib/profile-attributes";
import { PROFILE_PROMPTS } from "@/lib/profile-prompts";
import { getProductSettings } from "@/lib/product-settings";

const text = (max: number) => z.string().trim().max(max);
const choice = (allowed: Set<string>) => z.string().refine((value) => !value || allowed.has(value), "Invalid profile choice.");
const choices = (allowed: Set<string>) => z.array(choice(allowed)).max(60).transform((values) => [...new Set(values.filter(Boolean))]);
const ids = attributes.PROFILE_ATTRIBUTE_IDS;

// Allow incomplete answers, but never arbitrary columns or a client-supplied user ID.
export const onboardingAnswersSchema = z.object({
  displayName: text(40).optional(), dateOfBirth: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional(),
  showZodiac: z.boolean().optional(), city: text(80).optional(),
  countryCode: z.string().regex(/^$|^[A-Z]{2}$/).optional(),
  regionCode: text(20).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  minAge: z.number().int().min(18).max(99).optional(), maxAge: z.number().int().min(18).max(99).optional(),
  maxDistanceKm: z.number().min(1).max(500).optional(), bio: text(500).optional(),
  datingIntentions: choices(ids.datingIntentions).optional(), relationshipStyles: choices(ids.relationshipStyles).optional(),
  orientation: choice(ids.orientations).optional(), orientationCustom: text(60).optional(), showOrientation: z.boolean().optional(),
  interests: choices(ids.interests).optional(),
  prompts: z.array(z.object({ promptKey: choice(new Set(PROFILE_PROMPTS.map(([id]) => id))), answer: text(180) })).max(2).optional(),
  drinking: choice(ids.drinking).optional(), smoking: choice(ids.smoking).optional(), activityLevel: choice(ids.activity).optional(),
  pets: choices(ids.pets).optional(), childrenStatus: choice(ids.children).optional(), familyPlans: choice(ids.familyPlans).optional(),
  languages: choices(ids.languages).optional(), customLanguage: text(60).optional(), datingPrivacy: choice(ids.datingPrivacy).optional(),
});

export const onboardingRequestSchema = onboardingAnswersSchema.extend({
  stage: z.enum(["basics", "draft", "complete"]), step: z.number().int().min(0).max(12).optional(),
  referralCode: text(40).optional(),
});

export async function getOnboardingDraft(env: CloudflareEnv, userId: string) {
  const row = await env.DB.prepare("SELECT answers_json, step FROM onboarding_drafts WHERE user_id = ?")
    .bind(userId).first<{ answers_json: string; step: number }>();
  if (!row) return null;
  const answers = onboardingAnswersSchema.safeParse(JSON.parse(row.answers_json));
  return answers.success ? { answers: answers.data, step: row.step } : null;
}

export async function getOnboardingConfiguration(env: CloudflareEnv) {
  const settings = await getProductSettings(env.DB);
  return {
    intentions: attributes.DATING_INTENTION_OPTIONS.filter(([id]) => settings.onboardingIntentionIds.includes(id)),
    relationshipStyles: attributes.RELATIONSHIP_STYLE_OPTIONS, orientations: attributes.ORIENTATION_OPTIONS,
    interestGroups: attributes.PROFILE_INTEREST_GROUPS.map(([label, options]) => [label, options.filter(([id]) => settings.onboardingInterestIds.includes(id))] as const),
    prompts: PROFILE_PROMPTS, drinking: attributes.DRINKING_OPTIONS, smoking: attributes.SMOKING_OPTIONS,
    activity: attributes.ACTIVITY_OPTIONS, pets: attributes.PET_OPTIONS, children: attributes.CHILDREN_OPTIONS,
    familyPlans: attributes.FAMILY_PLAN_OPTIONS, languages: attributes.LANGUAGE_OPTIONS, datingPrivacy: attributes.DATING_PRIVACY_OPTIONS,
    minInterests: settings.onboardingMinInterests, maxInterests: settings.onboardingMaxInterests,
    defaults: { minAge: settings.onboardingDefaultMinAge, maxAge: settings.onboardingDefaultMaxAge, maxDistanceKm: settings.onboardingDefaultDistanceKm },
    photos: { min: 2, max: 6, maxBytes: 8 * 1024 * 1024 },
  };
}
