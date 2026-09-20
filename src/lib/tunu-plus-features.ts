export function getTunuFreeFeatures(freeDailyLikes: number, freeDailyIntroductions: number) {
  return [
    "Create your profile",
    "Swipe and Discover",
    "Match and message",
    "Basic age and distance filters",
    freeDailyLikes > 0 ? `Up to ${freeDailyLikes} likes per day` : "Likes during beta",
    freeDailyIntroductions > 0 ? `Up to ${freeDailyIntroductions} pre-match introductions per day` : "Pre-match introductions during beta",
    "See how many people like you",
    "Safety, block and report tools",
  ] as const;
}

export const TUNU_PLUS_FEATURES = [
  "See exactly who likes you before matching",
  "Unlimited likes",
  "Advanced discovery filters",
  "Rewind your last swipe",
  "Replay profiles you passed",
  "Unlimited pre-match introductions",
  "Incognito mode: only people you like can discover you",
  "TUNU+ member badge on your profile",
] as const;
