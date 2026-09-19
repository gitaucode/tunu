PRAGMA foreign_keys = ON;

CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_by TEXT
);

INSERT INTO app_settings (key, value, updated_by) VALUES
  ('maintenance_mode', 'false', 'migration'),
  ('maintenance_message', 'TUNU is getting a quick tune-up. Please check back shortly.', 'migration'),
  ('plus_enabled', 'true', 'migration'),
  ('referrals_enabled', 'true', 'migration'),
  ('replay_enabled', 'true', 'migration'),
  ('introductions_enabled', 'true', 'migration'),
  ('seeded_profiles_enabled', 'true', 'migration'),
  ('referral_reward_days', '30', 'migration'),
  ('waitlist_reward_days', '30', 'migration');
