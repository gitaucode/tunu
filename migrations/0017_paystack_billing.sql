PRAGMA foreign_keys = ON;

CREATE TABLE billing_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack',
  reference TEXT NOT NULL UNIQUE,
  provider_transaction_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('subscription_initial','subscription_renewal','prepaid')),
  channel TEXT,
  currency TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed','abandoned','refunded')),
  access_days INTEGER,
  paid_at INTEGER,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_billing_transactions_user_created
  ON billing_transactions(user_id, created_at DESC);
CREATE INDEX idx_billing_transactions_status_created
  ON billing_transactions(status, created_at DESC);
CREATE INDEX idx_billing_transactions_provider_id
  ON billing_transactions(provider_transaction_id);

CREATE TABLE billing_subscriptions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack',
  customer_code TEXT,
  subscription_code TEXT UNIQUE,
  email_token TEXT,
  plan_code TEXT,
  currency TEXT,
  amount INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','active','non_renewing','attention','cancelled','completed')),
  next_payment_at INTEGER,
  current_period_end INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_billing_subscriptions_status
  ON billing_subscriptions(status, next_payment_at);
CREATE INDEX idx_billing_subscriptions_code
  ON billing_subscriptions(subscription_code);

CREATE TABLE billing_webhook_events (
  event_key TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  provider_reference TEXT,
  processed_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_billing_webhook_events_processed
  ON billing_webhook_events(processed_at DESC);
