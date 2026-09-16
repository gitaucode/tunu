PRAGMA foreign_keys = ON;

CREATE TABLE tunu_plus_waitlist (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  joined_at INTEGER NOT NULL DEFAULT (unixepoch()),
  reward_granted_at INTEGER
);

CREATE INDEX idx_tunu_plus_waitlist_joined ON tunu_plus_waitlist(joined_at DESC);
