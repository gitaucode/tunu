export const PRODUCT_INTEREST_OPTIONS = [
  ["coffee", "Coffee"],
  ["books", "Books"],
  ["quiet_nights", "Quiet nights"],
  ["pets", "Pets"],
  ["photography", "Photography"],
  ["art", "Art"],
  ["music", "Music"],
  ["movies", "Movies"],
  ["food", "Food"],
  ["nightlife", "Nightlife"],
  ["beach", "Beach days"],
  ["fitness", "Fitness"],
  ["hiking", "Hiking"],
  ["travel", "Travel"],
  ["gaming", "Gaming"],
] as const;

export const PRODUCT_INTENTION_OPTIONS = [
  ["long_term", "Long-term relationship"],
  ["long_open_short", "Long-term, open to short"],
  ["dating", "Dating, seeing where it goes"],
  ["short_open_long", "Short-term, open to long"],
  ["casual", "Something casual"],
  ["friendship", "Friendship first"],
  ["figuring_out", "Still figuring it out"],
] as const;

export const PRODUCT_PROMPT_OPTIONS = [
  ["ideal_first_date", "My ideal first date..."],
  ["perfect_sunday", "A perfect Sunday looks like..."],
  ["green_flag", "A green flag I notice..."],
  ["quickest_way", "The quickest way to my heart..."],
  ["together_if", "We'll get along if..."],
  ["simple_pleasure", "My simple pleasure..."],
] as const;

export type ProductInterestId = typeof PRODUCT_INTEREST_OPTIONS[number][0];
export type ProductIntentionId = typeof PRODUCT_INTENTION_OPTIONS[number][0];
export type ProductPromptKey = typeof PRODUCT_PROMPT_OPTIONS[number][0];

export type ProductSettings = {
  discoveryPoolTarget: number;
  swipeDeckSize: number;
  onboardingDefaultDistanceKm: number;
  onboardingDefaultMinAge: number;
  onboardingDefaultMaxAge: number;
  onboardingMinInterests: number;
  onboardingMaxInterests: number;
  onboardingInterestIds: ProductInterestId[];
  onboardingIntentionIds: ProductIntentionId[];
  onboardingDefaultIntention: ProductIntentionId;
  onboardingPromptKey: ProductPromptKey;
  freeDailyLikes: number;
  freeDailyIntroductions: number;
  announcementEnabled: boolean;
  announcementTitle: string;
  announcementMessage: string;
  announcementDismissible: boolean;
};

export const DEFAULT_PRODUCT_SETTINGS: ProductSettings = {
  discoveryPoolTarget: 20,
  swipeDeckSize: 6,
  onboardingDefaultDistanceKm: 50,
  onboardingDefaultMinAge: 24,
  onboardingDefaultMaxAge: 45,
  onboardingMinInterests: 3,
  onboardingMaxInterests: 10,
  onboardingInterestIds: PRODUCT_INTEREST_OPTIONS.map(([id]) => id),
  onboardingIntentionIds: PRODUCT_INTENTION_OPTIONS.filter(([id]) => id !== "friendship").map(([id]) => id),
  onboardingDefaultIntention: "long_term",
  onboardingPromptKey: "ideal_first_date",
  freeDailyLikes: 20,
  freeDailyIntroductions: 3,
  announcementEnabled: false,
  announcementTitle: "A quick TUNU update",
  announcementMessage: "We’re making TUNU better. Thanks for being here while we grow.",
  announcementDismissible: true,
};

export const PRODUCT_SETTING_KEYS = {
  discoveryPoolTarget: "product_discovery_pool_target",
  swipeDeckSize: "product_swipe_deck_size",
  onboardingDefaultDistanceKm: "product_onboarding_default_distance_km",
  onboardingDefaultMinAge: "product_onboarding_default_min_age",
  onboardingDefaultMaxAge: "product_onboarding_default_max_age",
  onboardingMinInterests: "product_onboarding_min_interests",
  onboardingMaxInterests: "product_onboarding_max_interests",
  onboardingInterestIds: "product_onboarding_interest_ids",
  onboardingIntentionIds: "product_onboarding_intention_ids",
  onboardingDefaultIntention: "product_onboarding_default_intention",
  onboardingPromptKey: "product_onboarding_prompt_key",
  freeDailyLikes: "product_free_daily_likes",
  freeDailyIntroductions: "product_free_daily_introductions",
  announcementEnabled: "product_announcement_enabled",
  announcementTitle: "product_announcement_title",
  announcementMessage: "product_announcement_message",
  announcementDismissible: "product_announcement_dismissible",
} as const;

type ProductSettingProperty = keyof typeof PRODUCT_SETTING_KEYS;
export type ProductSettingKey = typeof PRODUCT_SETTING_KEYS[ProductSettingProperty];

const INTEREST_IDS = new Set<string>(PRODUCT_INTEREST_OPTIONS.map(([id]) => id));
const INTENTION_IDS = new Set<string>(PRODUCT_INTENTION_OPTIONS.map(([id]) => id));
const PROMPT_KEYS = new Set<string>(PRODUCT_PROMPT_OPTIONS.map(([id]) => id));

function integer(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function bool(value: string | undefined, fallback: boolean) {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return fallback;
}

function list<T extends string>(value: string | undefined, allowed: Set<string>, fallback: readonly T[]): T[] {
  if (!value) return [...fallback];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [...fallback];
    const clean = [...new Set(parsed.filter((item): item is T => typeof item === "string" && allowed.has(item)))];
    return clean.length ? clean : [...fallback];
  } catch {
    return [...fallback];
  }
}

export function productSettingsFromRows(rows: Array<{ key: string; value: string }>): ProductSettings {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const intentionIds = list(
    values.get(PRODUCT_SETTING_KEYS.onboardingIntentionIds),
    INTENTION_IDS,
    DEFAULT_PRODUCT_SETTINGS.onboardingIntentionIds,
  );
  const requestedDefaultIntention = values.get(PRODUCT_SETTING_KEYS.onboardingDefaultIntention);
  const defaultIntention = requestedDefaultIntention && intentionIds.includes(requestedDefaultIntention as ProductIntentionId)
    ? requestedDefaultIntention as ProductIntentionId
    : intentionIds[0] || DEFAULT_PRODUCT_SETTINGS.onboardingDefaultIntention;

  return {
    discoveryPoolTarget: integer(values.get(PRODUCT_SETTING_KEYS.discoveryPoolTarget), DEFAULT_PRODUCT_SETTINGS.discoveryPoolTarget, 5, 100),
    swipeDeckSize: integer(values.get(PRODUCT_SETTING_KEYS.swipeDeckSize), DEFAULT_PRODUCT_SETTINGS.swipeDeckSize, 2, 12),
    onboardingDefaultDistanceKm: integer(values.get(PRODUCT_SETTING_KEYS.onboardingDefaultDistanceKm), DEFAULT_PRODUCT_SETTINGS.onboardingDefaultDistanceKm, 5, 250),
    onboardingDefaultMinAge: integer(values.get(PRODUCT_SETTING_KEYS.onboardingDefaultMinAge), DEFAULT_PRODUCT_SETTINGS.onboardingDefaultMinAge, 18, 98),
    onboardingDefaultMaxAge: integer(values.get(PRODUCT_SETTING_KEYS.onboardingDefaultMaxAge), DEFAULT_PRODUCT_SETTINGS.onboardingDefaultMaxAge, 19, 99),
    onboardingMinInterests: integer(values.get(PRODUCT_SETTING_KEYS.onboardingMinInterests), DEFAULT_PRODUCT_SETTINGS.onboardingMinInterests, 1, 10),
    onboardingMaxInterests: integer(values.get(PRODUCT_SETTING_KEYS.onboardingMaxInterests), DEFAULT_PRODUCT_SETTINGS.onboardingMaxInterests, 1, PRODUCT_INTEREST_OPTIONS.length),
    onboardingInterestIds: list(
      values.get(PRODUCT_SETTING_KEYS.onboardingInterestIds),
      INTEREST_IDS,
      DEFAULT_PRODUCT_SETTINGS.onboardingInterestIds,
    ),
    onboardingIntentionIds: intentionIds,
    onboardingDefaultIntention: defaultIntention,
    onboardingPromptKey: PROMPT_KEYS.has(String(values.get(PRODUCT_SETTING_KEYS.onboardingPromptKey)))
      ? values.get(PRODUCT_SETTING_KEYS.onboardingPromptKey) as ProductPromptKey
      : DEFAULT_PRODUCT_SETTINGS.onboardingPromptKey,
    freeDailyLikes: integer(values.get(PRODUCT_SETTING_KEYS.freeDailyLikes), DEFAULT_PRODUCT_SETTINGS.freeDailyLikes, 0, 500),
    freeDailyIntroductions: integer(values.get(PRODUCT_SETTING_KEYS.freeDailyIntroductions), DEFAULT_PRODUCT_SETTINGS.freeDailyIntroductions, 0, 100),
    announcementEnabled: bool(values.get(PRODUCT_SETTING_KEYS.announcementEnabled), DEFAULT_PRODUCT_SETTINGS.announcementEnabled),
    announcementTitle: values.get(PRODUCT_SETTING_KEYS.announcementTitle)?.trim() || DEFAULT_PRODUCT_SETTINGS.announcementTitle,
    announcementMessage: values.get(PRODUCT_SETTING_KEYS.announcementMessage)?.trim() || DEFAULT_PRODUCT_SETTINGS.announcementMessage,
    announcementDismissible: bool(values.get(PRODUCT_SETTING_KEYS.announcementDismissible), DEFAULT_PRODUCT_SETTINGS.announcementDismissible),
  };
}

export async function getProductSettings(db: D1Database): Promise<ProductSettings> {
  try {
    const keys = Object.values(PRODUCT_SETTING_KEYS);
    const rows = await db.prepare(
      `SELECT key, value FROM app_settings WHERE key IN (${keys.map(() => "?").join(",")})`,
    ).bind(...keys).all<{ key: string; value: string }>();
    return productSettingsFromRows(rows.results);
  } catch (error) {
    console.warn("TUNU product settings unavailable; using defaults.", error);
    return DEFAULT_PRODUCT_SETTINGS;
  }
}

export function validateProductSettings(input: Partial<ProductSettings>): ProductSettings {
  const next = { ...DEFAULT_PRODUCT_SETTINGS, ...input } as ProductSettings;

  const requireInteger = (key: keyof ProductSettings, min: number, max: number) => {
    const value = Number(next[key]);
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`${String(key)} must be between ${min} and ${max}.`);
    }
  };

  requireInteger("discoveryPoolTarget", 5, 100);
  requireInteger("swipeDeckSize", 2, 12);
  requireInteger("onboardingDefaultDistanceKm", 5, 250);
  requireInteger("onboardingDefaultMinAge", 18, 98);
  requireInteger("onboardingDefaultMaxAge", 19, 99);
  requireInteger("onboardingMinInterests", 1, 10);
  requireInteger("onboardingMaxInterests", 1, PRODUCT_INTEREST_OPTIONS.length);
  requireInteger("freeDailyLikes", 0, 500);
  requireInteger("freeDailyIntroductions", 0, 100);

  if (next.discoveryPoolTarget < next.swipeDeckSize) {
    throw new Error("Discovery pool target cannot be smaller than the swipe deck.");
  }
  if (next.onboardingDefaultMaxAge < next.onboardingDefaultMinAge) {
    throw new Error("Default maximum age must be at least the default minimum age.");
  }
  if (next.onboardingMaxInterests < next.onboardingMinInterests) {
    throw new Error("Maximum interests cannot be lower than minimum interests.");
  }

  next.onboardingInterestIds = [...new Set(next.onboardingInterestIds.filter((id) => INTEREST_IDS.has(id)))];
  next.onboardingIntentionIds = [...new Set(next.onboardingIntentionIds.filter((id) => INTENTION_IDS.has(id)))];
  if (next.onboardingInterestIds.length < next.onboardingMinInterests) {
    throw new Error("Enable at least as many interests as the minimum required.");
  }
  if (!next.onboardingIntentionIds.length) {
    throw new Error("Enable at least one dating intention.");
  }
  if (!next.onboardingIntentionIds.includes(next.onboardingDefaultIntention)) {
    throw new Error("The default dating intention must also be enabled.");
  }
  if (!PROMPT_KEYS.has(next.onboardingPromptKey)) {
    throw new Error("Choose a supported onboarding prompt.");
  }

  if (typeof next.announcementEnabled !== "boolean" || typeof next.announcementDismissible !== "boolean") {
    throw new Error("Announcement switches must be on or off.");
  }
  next.announcementTitle = String(next.announcementTitle || "").trim();
  next.announcementMessage = String(next.announcementMessage || "").trim();
  if (next.announcementTitle.length < 2 || next.announcementTitle.length > 80) {
    throw new Error("Announcement title must be between 2 and 80 characters.");
  }
  if (next.announcementMessage.length < 5 || next.announcementMessage.length > 280) {
    throw new Error("Announcement message must be between 5 and 280 characters.");
  }

  return next;
}

export function serializeProductSetting(property: ProductSettingProperty, settings: ProductSettings) {
  const value = settings[property];
  if (Array.isArray(value)) return JSON.stringify(value);
  return String(value);
}
