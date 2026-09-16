PRAGMA foreign_keys = ON;

CREATE TABLE tunu_plus_entitlements (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plus_until INTEGER NOT NULL,
  last_source TEXT NOT NULL DEFAULT 'referral' CHECK (last_source IN ('referral','paid','promo','admin')),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_tunu_plus_active ON tunu_plus_entitlements(plus_until);

CREATE TABLE referral_codes (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE referrals (
  id TEXT PRIMARY KEY,
  inviter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','qualified','cancelled')),
  reward_days INTEGER NOT NULL DEFAULT 30 CHECK (reward_days > 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  qualified_at INTEGER,
  CHECK (inviter_user_id <> invited_user_id)
);

CREATE INDEX idx_referrals_inviter ON referrals(inviter_user_id, status, created_at DESC);
CREATE INDEX idx_referrals_code ON referrals(code);
