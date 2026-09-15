PRAGMA foreign_keys = ON;

CREATE INDEX IF NOT EXISTS idx_profile_photos_primary
ON profile_photos(user_id, is_primary, position);

CREATE INDEX IF NOT EXISTS idx_profiles_discovery
ON profiles(is_discoverable, profile_completed_at, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_blocks_blocked
ON blocks(blocked_id, blocker_id);

CREATE INDEX IF NOT EXISTS idx_messages_unread
ON messages(conversation_id, read_at, deleted_at, sender_id);

CREATE INDEX IF NOT EXISTS idx_matches_active_a
ON matches(user_a_id, unmatched_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_matches_active_b
ON matches(user_b_id, unmatched_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_likes_sender_created
ON likes(sender_id, created_at DESC);

PRAGMA optimize;
