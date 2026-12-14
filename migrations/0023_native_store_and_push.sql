PRAGMA foreign_keys = ON;

CREATE TABLE google_play_accounts (
  account_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL
);

-- Keep token ownership after account deletion to prevent another account claiming it.
CREATE TABLE google_play_subscriptions (
  purchase_token TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  account_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  base_plan_id TEXT NOT NULL,
  state TEXT NOT NULL,
  expires_at INTEGER NOT NULL DEFAULT 0,
  auto_renew INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_google_play_user ON google_play_subscriptions(user_id, expires_at);

-- All read paths (including Incognito SQL and badges) use the same entitlement.
-- Keep separate writable sources so Play refunds never remove web/referral grants.
CREATE VIEW tunu_plus_access AS
WITH combined AS (
  SELECT user_id, plus_until, last_source, updated_at FROM tunu_plus_entitlements
  UNION ALL
  SELECT user_id, expires_at AS plus_until, 'paid' AS last_source, updated_at
  FROM google_play_subscriptions
  WHERE user_id IS NOT NULL AND state IN (
    'SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED'
  )
), ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY plus_until DESC, updated_at DESC) AS rank
  FROM combined
)
SELECT user_id, plus_until, last_source, updated_at FROM ranked WHERE rank=1;

CREATE TABLE native_push_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_native_push_user ON native_push_tokens(user_id, updated_at);
