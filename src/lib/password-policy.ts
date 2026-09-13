export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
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
    lowercase: boolean;
    uppercase: boolean;
    number: boolean;
    variety: boolean;
    common: boolean;
    repeated: boolean;
  };
  message: string | null;
};

export function checkPassword(password: string): PasswordCheck {
  const normalized = password.trim().toLowerCase();
  const lowercase = /[a-z]/.test(password);
  const uppercase = /[A-Z]/.test(password);
  const number = /\d/.test(password);
  const checks = {
    length: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    lowercase,
    uppercase,
    number,
    variety: lowercase && uppercase && number,
    common: normalized.length > 0 && !COMMON_PASSWORDS.has(normalized),
    repeated: !/(.)\1{5,}/.test(password),
  };

  const coreChecks = [checks.length, checks.lowercase, checks.uppercase, checks.number, checks.common, checks.repeated];
  const score = coreChecks.filter(Boolean).length;
  let message: string | null = null;

  if (!checks.length) message = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  else if (!checks.lowercase) message = "Add at least one lowercase letter.";
  else if (!checks.uppercase) message = "Add at least one uppercase letter.";
  else if (!checks.number) message = "Add at least one number.";
  else if (!checks.common) message = "That password is too common. Choose something harder to guess.";
  else if (!checks.repeated) message = "Avoid repeating the same character many times.";

  return {
    valid: coreChecks.every(Boolean),
    score,
    checks,
    message,
  };
}
