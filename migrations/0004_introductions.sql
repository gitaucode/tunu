PRAGMA foreign_keys = ON;

ALTER TABLE user_settings
ADD COLUMN allow_introductions INTEGER NOT NULL DEFAULT 0 CHECK (allow_introductions IN (0,1));

CREATE TABLE introductions (
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_key TEXT NOT NULL CHECK (template_key IN ('noticed_you','something_in_common','get_to_know_you','good_energy')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(sender_id, recipient_id),
  CHECK (sender_id <> recipient_id)
);

CREATE INDEX idx_introductions_recipient ON introductions(recipient_id, created_at DESC);
