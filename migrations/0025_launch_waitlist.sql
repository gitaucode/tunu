-- People who asked, on the marketing site, to hear when TUNU launches on their phone.
-- Not linked to accounts: they haven't signed up yet. Being on this list can reveal
-- sexual orientation, so store only what the launch email needs.
CREATE TABLE launch_waitlist (
  email TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  consented_at INTEGER NOT NULL,
  joined_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_launch_waitlist_joined ON launch_waitlist(joined_at DESC);
