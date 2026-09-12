export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_PASSWORDS = new Set([
  "password",
  "password123",
  "password1234",
  "qwerty",
  "qwerty123",
  "12345678",
  "123456789",
  "1234567890",
  "letmein",
  "welcome",
  "welcome123",
  "admin",
  "iloveyou",
  "tunu1234",
]);

export type PasswordCheck = {
  valid: boolean;
  score: number;
  checks: {
    length: boolean;
    variety: boolean;
    common: boolean;
    repeated: boolean;
  };
  message: string | null;
};

function characterClassCount(password: string) {
  return [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

export function checkPassword(password: string): PasswordCheck {
  const normalized = password.trim().toLowerCase();
  const checks = {
    length: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    variety: characterClassCount(password) >= 3,
    common: normalized.length > 0 && !COMMON_PASSWORDS.has(normalized),
    repeated: !/(.)\1{5,}/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;
  let message: string | null = null;

  if (!checks.length) message = `Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`;
  else if (!checks.variety) message = "Use a mix of letters, numbers and symbols.";
  else if (!checks.common) message = "That password is too common. Choose something harder to guess.";
  else if (!checks.repeated) message = "Avoid long runs of the same character.";

  return {
    valid: score === 4,
    score,
    checks,
    message,
  };
}
