PRAGMA foreign_keys = ON;

ALTER TABLE user_settings
ADD COLUMN incognito_mode INTEGER NOT NULL DEFAULT 0 CHECK (incognito_mode IN (0,1));

ALTER TABLE dating_preferences
ADD COLUMN plus_intention TEXT;

ALTER TABLE dating_preferences
ADD COLUMN plus_interest_id TEXT;

ALTER TABLE dating_preferences
ADD COLUMN plus_verified_only INTEGER NOT NULL DEFAULT 0 CHECK (plus_verified_only IN (0,1));

ALTER TABLE dating_preferences
ADD COLUMN plus_new_members_only INTEGER NOT NULL DEFAULT 0 CHECK (plus_new_members_only IN (0,1));

ALTER TABLE dating_preferences
ADD COLUMN plus_complete_profiles_only INTEGER NOT NULL DEFAULT 0 CHECK (plus_complete_profiles_only IN (0,1));

INSERT INTO app_settings (key, value, updated_at, updated_by)
VALUES
  ('product_free_daily_likes', '20', unixepoch(), 'migration'),
  ('product_free_daily_introductions', '3', unixepoch(), 'migration')
ON CONFLICT(key) DO UPDATE SET
  value = excluded.value,
  updated_at = excluded.updated_at,
  updated_by = excluded.updated_by;
