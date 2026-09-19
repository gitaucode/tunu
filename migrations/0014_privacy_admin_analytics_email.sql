PRAGMA foreign_keys = ON;

ALTER TABLE user_settings
ADD COLUMN email_activity INTEGER NOT NULL DEFAULT 0 CHECK (email_activity IN (0,1));

CREATE TABLE admin_roles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('moderator','admin')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE moderation_actions (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  notes TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_moderation_actions_created ON moderation_actions(created_at DESC);
CREATE INDEX idx_moderation_actions_target ON moderation_actions(target_user_id, created_at DESC);

CREATE TABLE analytics_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL,
  properties_json TEXT NOT NULL DEFAULT '{}',
  dedupe_key TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_analytics_events_name_created ON analytics_events(event_name, created_at DESC);
CREATE INDEX idx_analytics_events_user_created ON analytics_events(user_id, created_at DESC);
CREATE UNIQUE INDEX idx_analytics_events_dedupe ON analytics_events(dedupe_key) WHERE dedupe_key IS NOT NULL;
