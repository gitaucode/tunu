-- Grandfather established TUNU accounts that completed onboarding before
-- email verification became mandatory. New accounts cannot complete
-- onboarding without verification, so a completed profile is a safe marker
-- for a legacy account that predates the requirement.

UPDATE "user"
SET
  "emailVerified" = 1,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "emailVerified" = 0
  AND id IN (
    SELECT user_id
    FROM profiles
    WHERE profile_completed_at IS NOT NULL
  );

UPDATE users
SET
  email_verified_at = COALESCE(email_verified_at, unixepoch()),
  updated_at = unixepoch()
WHERE id IN (
  SELECT user_id
  FROM profiles
  WHERE profile_completed_at IS NOT NULL
);
