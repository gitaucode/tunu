export type ProfileOption = readonly [id: string, label: string];
export type ProfileOptionGroup = readonly [label: string, options: readonly ProfileOption[]];

export const DATING_INTENTION_OPTIONS = [
  ["life_partner", "Life partner"],
  ["long_term", "Long-term relationship"],
  ["serious_dating", "Serious dating"],
  ["casual_dating", "Casual dating"],
  ["intimacy_no_commitment", "Intimacy without commitment"],
  ["new_connections", "New connections"],
  ["figuring_out", "Still figuring it out"],
] as const satisfies readonly ProfileOption[];

export const RELATIONSHIP_STYLE_OPTIONS = [
  ["monogamous", "Monogamous"],
  ["ethical_non_monogamy", "Ethical non-monogamy"],
  ["open_relationship", "Open relationship"],
  ["open_to_exploring", "Open to exploring"],
  ["not_sure", "Not sure yet"],
] as const satisfies readonly ProfileOption[];

export const ORIENTATION_OPTIONS = [
  ["lesbian", "Lesbian"],
  ["bisexual", "Bisexual"],
  ["queer", "Queer"],
  ["pansexual", "Pansexual"],
  ["questioning", "Questioning"],
  ["self_describe", "Self-describe"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const DRINKING_OPTIONS = [
  ["never", "Never"],
  ["occasionally", "Occasionally"],
  ["socially", "Socially"],
  ["regularly", "Regularly"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const SMOKING_OPTIONS = [
  ["no", "No"],
  ["occasionally", "Occasionally"],
  ["yes", "Yes"],
  ["trying_to_quit", "Trying to quit"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const ACTIVITY_OPTIONS = [
  ["gym_regular", "Gym regular"],
  ["active", "Active"],
  ["sometimes", "Sometimes"],
  ["not_my_thing", "Not really my thing"],
] as const satisfies readonly ProfileOption[];

export const PET_OPTIONS = [
  ["dog_person", "Dog person"],
  ["cat_person", "Cat person"],
  ["both", "Both"],
  ["other_pets", "Other pets"],
  ["love_animals_no_pets", "Love animals but don't have any"],
  ["not_pet_person", "Not a pet person"],
] as const satisfies readonly ProfileOption[];

export const CHILDREN_OPTIONS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const FAMILY_PLAN_OPTIONS = [
  ["definitely_want", "Definitely want them"],
  ["open_to_children", "Open to children"],
  ["do_not_want", "Don't want children"],
  ["not_sure", "Not sure"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const LANGUAGE_OPTIONS = [
  ["english", "English"],
  ["swahili", "Swahili"],
  ["french", "French"],
  ["arabic", "Arabic"],
  ["portuguese", "Portuguese"],
  ["afrikaans", "Afrikaans"],
  ["other", "Other"],
] as const satisfies readonly ProfileOption[];

export const DATING_PRIVACY_OPTIONS = [
  ["very_private", "I'm very private"],
  ["private_at_first", "Private at first"],
  ["comfortable_open", "I'm comfortable being open"],
  ["depends", "It depends on the situation"],
  ["prefer_not_say", "Prefer not to say"],
] as const satisfies readonly ProfileOption[];

export const PROFILE_INTEREST_GROUPS: readonly ProfileOptionGroup[] = [
  ["Music", [["afrobeats", "Afrobeats"], ["r_and_b", "R&B"], ["hip_hop", "Hip-hop"], ["amapiano", "Amapiano"], ["gospel", "Gospel"], ["jazz", "Jazz"], ["rock", "Rock"], ["alternative", "Alternative"]]],
  ["Going out", [["clubbing", "Clubbing"], ["live_music", "Live music"], ["restaurants", "Restaurants"], ["cafes", "Cafés"], ["festivals", "Festivals"], ["karaoke", "Karaoke"]]],
  ["Staying in", [["movies", "Movies"], ["gaming", "Gaming"], ["cooking", "Cooking"], ["reading", "Reading"], ["netflix_nights", "Netflix nights"], ["board_games", "Board games"]]],
  ["Active", [["gym", "Gym"], ["running", "Running"], ["hiking", "Hiking"], ["swimming", "Swimming"], ["football", "Football"], ["yoga", "Yoga"], ["cycling", "Cycling"]]],
  ["Creative", [["photography", "Photography"], ["fashion", "Fashion"], ["art", "Art"], ["writing", "Writing"], ["design", "Design"], ["makeup", "Makeup"], ["dancing", "Dancing"]]],
  ["Lifestyle", [["travel", "Travel"], ["foodie", "Foodie"], ["nature", "Nature"], ["wellness", "Wellness"], ["cars", "Cars"], ["tech", "Tech"], ["entrepreneurship", "Entrepreneurship"]]],
  ["Community", [["volunteering", "Volunteering"], ["environment", "Environment"], ["womens_issues", "Women's issues"], ["lgbtq_community", "LGBTQ+ community"]]],
] as const;

export const PROFILE_INTEREST_OPTIONS: readonly ProfileOption[] = PROFILE_INTEREST_GROUPS.flatMap(([, options]) => options);
export const LEGACY_PROFILE_INTEREST_OPTIONS: readonly ProfileOption[] = [
  ["coffee", "Coffee"], ["books", "Books"], ["quiet_nights", "Quiet nights"], ["pets", "Pets"],
  ["music", "Music"], ["food", "Food"], ["fitness", "Fitness"], ["beach", "Beach days"], ["nightlife", "Nightlife"],
];
export const MIN_PROFILE_INTERESTS = 5;
export const MAX_PROFILE_INTERESTS = 8;

const ids = <T extends ReadonlyArray<readonly [string, string]>>(options: T) => new Set<string>(options.map(([id]) => id));

export const PROFILE_ATTRIBUTE_IDS = {
  datingIntentions: ids(DATING_INTENTION_OPTIONS),
  relationshipStyles: ids(RELATIONSHIP_STYLE_OPTIONS),
  orientations: ids(ORIENTATION_OPTIONS),
  drinking: ids(DRINKING_OPTIONS),
  smoking: ids(SMOKING_OPTIONS),
  activity: ids(ACTIVITY_OPTIONS),
  pets: ids(PET_OPTIONS),
  children: ids(CHILDREN_OPTIONS),
  familyPlans: ids(FAMILY_PLAN_OPTIONS),
  languages: ids(LANGUAGE_OPTIONS),
  datingPrivacy: ids(DATING_PRIVACY_OPTIONS),
  interests: ids([...PROFILE_INTEREST_OPTIONS, ...LEGACY_PROFILE_INTEREST_OPTIONS]),
};

export type StructuredProfileInput = {
  datingIntentions?: string[];
  relationshipStyles?: string[];
  orientation?: string;
  orientationCustom?: string;
  showOrientation?: boolean;
  showZodiac?: boolean;
  drinking?: string;
  smoking?: string;
  activityLevel?: string;
  pets?: string[];
  childrenStatus?: string;
  familyPlans?: string;
  languages?: string[];
  customLanguage?: string;
  datingPrivacy?: string;
};

export function zodiacFromDateOfBirth(dateOfBirth: string) {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const signs = [
    ["Capricorn", "♑", 19], ["Aquarius", "♒", 18], ["Pisces", "♓", 20],
    ["Aries", "♈", 19], ["Taurus", "♉", 20], ["Gemini", "♊", 20],
    ["Cancer", "♋", 22], ["Leo", "♌", 22], ["Virgo", "♍", 22],
    ["Libra", "♎", 22], ["Scorpio", "♏", 21], ["Sagittarius", "♐", 21],
  ] as const;
  if (month < 1 || month > 12) return null;
  const current = signs[month - 1];
  const next = signs[month % 12];
  const selected = day > current[2] ? next : current;
  return { key: selected[0].toLowerCase(), label: selected[0], symbol: selected[1] };
}

export function zodiacDisplay(sign: string | null | undefined) {
  if (!sign) return null;
  const symbols: Record<string, string> = {
    aries: "♈", taurus: "♉", gemini: "♊", cancer: "♋", leo: "♌", virgo: "♍",
    libra: "♎", scorpio: "♏", sagittarius: "♐", capricorn: "♑", aquarius: "♒", pisces: "♓",
  };
  return `${sign.charAt(0).toUpperCase()}${sign.slice(1)}${symbols[sign] ? ` ${symbols[sign]}` : ""}`;
}

export function labelFor(options: ReadonlyArray<readonly [string, string]>, value: string | null | undefined) {
  return options.find(([id]) => id === value)?.[1] || value || "Not set";
}
