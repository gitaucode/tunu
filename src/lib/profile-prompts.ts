import type { ProfileOption, ProfileOptionGroup } from "@/lib/profile-attributes";

export const PROFILE_PROMPT_GROUPS: readonly ProfileOptionGroup[] = [
  ["Dating", [
    ["ideal_first_date", "My ideal first date is..."],
    ["looking_for_someone", "I'm looking for someone who..."],
    ["quickest_way", "The quickest way to my heart is..."],
    ["green_flag", "A green flag I always notice..."],
    ["relationship_works", "A relationship works for me when..."],
    ["together_if", "We will get along if..."],
  ]],
  ["Personality", [
    ["friends_describe", "My friends would describe me as..."],
    ["unexpected_about_me", "Something people don't expect about me..."],
    ["passionate_about", "I'm ridiculously passionate about..."],
    ["perfect_sunday", "My perfect Sunday looks like..."],
    ["happiest_when", "I'm happiest when..."],
    ["guilty_pleasure", "My guilty pleasure is..."],
  ]],
  ["Fun", [
    ["never_say_no", "I'll never say no to..."],
    ["song_on_repeat", "The song currently on repeat..."],
    ["food_opinion", "My controversial food opinion..."],
    ["recommendations_for", "Give me recommendations for..."],
    ["challenge_you", "I'll challenge you to..."],
    ["two_truths", "Two truths and a lie..."],
  ]],
  ["Deeper", [
    ["working_toward", "Something I'm working toward..."],
    ["value_most", "I value most..."],
    ["proud_of", "I'm proud of..."],
    ["want_more_of", "Something I want more of in my life..."],
    ["relationship_energy", "The kind of energy I bring to a relationship..."],
  ]],
  ["More", [
    ["simple_pleasure", "My simple pleasure..."],
    ["ask_me_about", "Ask me about..."],
    ["skip_small_talk", "Let’s skip the small talk and discuss..."],
    ["currently_excited", "Something I’m excited about right now..."],
    ["first_date_vote", "For a first date, I vote for..."],
  ]],
] as const;

export const PROFILE_PROMPTS: readonly ProfileOption[] = PROFILE_PROMPT_GROUPS.flatMap(([, prompts]) => prompts);

export type ProfilePromptKey = (typeof PROFILE_PROMPTS)[number][0];

export const PROFILE_PROMPT_LABELS: Record<string, string> = Object.fromEntries(PROFILE_PROMPTS);
