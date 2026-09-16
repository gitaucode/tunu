PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profile_favorites (
  viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(viewer_user_id, target_user_id),
  CHECK (viewer_user_id <> target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_favorites_viewer_created
ON profile_favorites(viewer_user_id, created_at DESC);
