-- Additive: browser subscriptions, preferences and existing unread state stay intact.
ALTER TABLE notifications ADD COLUMN event_key TEXT;
CREATE UNIQUE INDEX idx_notifications_event ON notifications(user_id, type, event_key) WHERE event_key IS NOT NULL;

CREATE TABLE native_push_devices (
  id TEXT PRIMARY KEY,
  installation_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  expo_token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK(platform IN ('android','ios')),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_native_push_user ON native_push_devices(user_id);

-- Claim before contacting Expo. Ambiguous transport failures are not resent:
-- without a provider idempotency key, a retry could create a duplicate alert.
CREATE TABLE native_push_deliveries (
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  registration_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('claimed','accepted','delivered','failed','unknown')),
  ticket_id TEXT,
  error_code TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  checked_at INTEGER,
  PRIMARY KEY(notification_id,registration_id)
);
CREATE INDEX idx_native_push_receipts ON native_push_deliveries(state,created_at);
