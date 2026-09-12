export const PROFILE_PROMPTS = [
  ["ideal_first_date", "My ideal first date..."],
  ["perfect_sunday", "A perfect Sunday looks like..."],
  ["green_flag", "A green flag I notice..."],
  ["quickest_way", "The quickest way to my heart..."],
  ["together_if", "We'll get along if..."],
  ["simple_pleasure", "My simple pleasure..."],
] as const;

export type ProfilePromptKey = (typeof PROFILE_PROMPTS)[number][0];

export const PROFILE_PROMPT_LABELS: Record<string, string> = Object.fromEntries(PROFILE_PROMPTS);
