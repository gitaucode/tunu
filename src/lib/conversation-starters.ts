type ConversationStarterInput = {
  interestLabel?: string | null;
  promptAnswer?: string | null;
};

function shortSnippet(value: string, maxLength = 64) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export function buildConversationStarters({ interestLabel, promptAnswer }: ConversationStarterInput) {
  const starters: string[] = [];

  if (interestLabel?.trim()) {
    starters.push(`What got you into ${interestLabel.trim().toLowerCase()}?`);
  }

  if (promptAnswer?.trim()) {
    starters.push(`I liked your answer about “${shortSnippet(promptAnswer)}”. Tell me more?`);
  }

  starters.push(
    "What does your ideal first date look like?",
    "What’s something you could talk about for hours?",
    "What are you looking forward to this week?",
  );

  return [...new Set(starters)].slice(0, 3);
}
