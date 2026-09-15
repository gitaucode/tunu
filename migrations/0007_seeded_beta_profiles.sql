PRAGMA foreign_keys = ON;

ALTER TABLE profiles
ADD COLUMN is_seeded INTEGER NOT NULL DEFAULT 0 CHECK (is_seeded IN (0,1));

CREATE INDEX idx_profiles_seeded ON profiles(is_seeded, is_discoverable, profile_completed_at);

CREATE TABLE seeded_profile_actions (
  viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seeded_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('interest','pass')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(viewer_user_id, seeded_user_id),
  CHECK (viewer_user_id <> seeded_user_id)
);

CREATE INDEX idx_seeded_profile_actions_viewer
ON seeded_profile_actions(viewer_user_id, created_at DESC);
