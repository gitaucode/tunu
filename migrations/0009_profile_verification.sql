PRAGMA foreign_keys = ON;

ALTER TABLE profiles
ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0,1));

UPDATE profiles
SET display_name = 'Sharon', is_verified = 1, updated_at = unixepoch()
WHERE user_id = 'seed:beta:amina';
