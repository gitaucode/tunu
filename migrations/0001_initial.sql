PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','under_review','suspended','banned','deleted')),
  email_verified_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  city TEXT,
  country_code TEXT,
  latitude REAL,
  longitude REAL,
  show_distance INTEGER NOT NULL DEFAULT 1 CHECK (show_distance IN (0,1)),
  bio TEXT NOT NULL DEFAULT '',
  dating_intention TEXT,
  is_discoverable INTEGER NOT NULL DEFAULT 1 CHECK (is_discoverable IN (0,1)),
  profile_completed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE profile_photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  blurred_r2_key TEXT NOT NULL UNIQUE,
  thumbnail_r2_key TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','after_match','approval_required')),
  position INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1)),
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending','approved','rejected')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_profile_photos_user ON profile_photos(user_id, position);

CREATE TABLE profile_prompts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt_key TEXT NOT NULL,
  answer TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, prompt_key)
);

CREATE TABLE interests (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL UNIQUE
);

CREATE TABLE profile_interests (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id TEXT NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  PRIMARY KEY(user_id, interest_id)
);

CREATE TABLE dating_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  min_age INTEGER NOT NULL DEFAULT 21,
  max_age INTEGER NOT NULL DEFAULT 45,
  max_distance_km INTEGER NOT NULL DEFAULT 50,
  show_private_photo_profiles INTEGER NOT NULL DEFAULT 1 CHECK (show_private_photo_profiles IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (min_age >= 18 AND max_age >= min_age)
);

CREATE TABLE likes (
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(sender_id, recipient_id),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX idx_likes_recipient ON likes(recipient_id, created_at DESC);

CREATE TABLE passes (
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(sender_id, recipient_id),
  CHECK (sender_id <> recipient_id)
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  user_a_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  unmatched_at INTEGER,
  CHECK (user_a_id < user_b_id),
  UNIQUE(user_a_id, user_b_id)
);
CREATE INDEX idx_matches_a ON matches(user_a_id, created_at DESC);
CREATE INDEX idx_matches_b ON matches(user_b_id, created_at DESC);

CREATE TABLE photo_access (
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_at INTEGER NOT NULL DEFAULT (unixepoch()),
  revoked_at INTEGER,
  PRIMARY KEY(owner_user_id, viewer_user_id),
  CHECK (owner_user_id <> viewer_user_id)
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  last_message_at INTEGER
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  read_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX idx_messages_conversation ON messages(conversation_id, created_at DESC);

CREATE TABLE blocks (
  blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
  message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (reporter_id <> reported_user_id)
);
CREATE INDEX idx_reports_status ON reports(status, created_at DESC);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  read_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_notifications_user ON notifications(user_id, read_at, created_at DESC);

CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_matches INTEGER NOT NULL DEFAULT 1 CHECK (push_matches IN (0,1)),
  push_messages INTEGER NOT NULL DEFAULT 1 CHECK (push_messages IN (0,1)),
  email_product_updates INTEGER NOT NULL DEFAULT 0 CHECK (email_product_updates IN (0,1)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
