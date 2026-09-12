export const INTRODUCTION_TEMPLATES = {
  noticed_you: "Your profile caught my attention.",
  something_in_common: "We seem to have a few things in common.",
  get_to_know_you: "You seem like someone I’d enjoy getting to know.",
  good_energy: "You seem to have really good energy.",
} as const;

export type IntroductionTemplateKey = keyof typeof INTRODUCTION_TEMPLATES;

export const INTRODUCTION_TEMPLATE_KEYS = Object.keys(INTRODUCTION_TEMPLATES) as IntroductionTemplateKey[];
