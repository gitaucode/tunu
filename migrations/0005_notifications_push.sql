ALTER TABLE user_settings ADD COLUMN push_likes INTEGER NOT NULL DEFAULT 1 CHECK (push_likes IN (0,1));
ALTER TABLE user_settings ADD COLUMN push_introductions INTEGER NOT NULL DEFAULT 1 CHECK (push_introductions IN (0,1));

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id, updated_at DESC);
