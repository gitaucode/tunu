export const INTRODUCTION_TEMPLATES = {
  noticed_you: "Your profile caught my attention—what should I ask you about first?",
  something_in_common: "We seem to have a few things in common. What are you most into lately?",
  get_to_know_you: "You seem like someone I’d enjoy getting to know. What does a great weekend look like for you?",
  good_energy: "You seem to have really good energy. What’s been making you smile lately?",
} as const;

export type IntroductionTemplateKey = keyof typeof INTRODUCTION_TEMPLATES;

export const INTRODUCTION_TEMPLATE_KEYS = Object.keys(INTRODUCTION_TEMPLATES) as IntroductionTemplateKey[];

export type LikedDetail = { kind: "photo" } | { kind: "prompt"; question: string };

/** The introduction text, prefixed with the photo or prompt it was sent about. */
export function introductionMessage(templateKey: IntroductionTemplateKey, liked: LikedDetail | null) {
  const text = INTRODUCTION_TEMPLATES[templateKey];
  if (liked?.kind === "prompt") return `About your answer to “${liked.question}”: ${text}`;
  if (liked?.kind === "photo") return `About your photo: ${text}`;
  return text;
}
