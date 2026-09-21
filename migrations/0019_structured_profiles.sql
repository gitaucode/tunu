PRAGMA foreign_keys = ON;

CREATE TABLE profile_attributes (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  orientation TEXT,
  orientation_custom TEXT,
  show_orientation INTEGER NOT NULL DEFAULT 0 CHECK (show_orientation IN (0,1)),
  zodiac_sign TEXT,
  show_zodiac INTEGER NOT NULL DEFAULT 1 CHECK (show_zodiac IN (0,1)),
  drinking TEXT,
  smoking TEXT,
  activity_level TEXT,
  children_status TEXT,
  family_plans TEXT,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE profile_dating_intentions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  intention TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, intention)
);
CREATE INDEX idx_profile_dating_intentions_value ON profile_dating_intentions(intention, user_id);

CREATE TABLE profile_relationship_styles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relationship_style TEXT NOT NULL,
  PRIMARY KEY (user_id, relationship_style)
);
CREATE INDEX idx_profile_relationship_styles_value ON profile_relationship_styles(relationship_style, user_id);

CREATE TABLE profile_pets (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pet_preference TEXT NOT NULL,
  PRIMARY KEY (user_id, pet_preference)
);

CREATE TABLE profile_languages (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  custom_label TEXT,
  PRIMARY KEY (user_id, language)
);
CREATE INDEX idx_profile_languages_value ON profile_languages(language, user_id);

CREATE TABLE profile_sensitive_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  dating_privacy TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT OR IGNORE INTO profile_dating_intentions (user_id, intention, position)
SELECT user_id,
  CASE dating_intention
    WHEN 'long_open_short' THEN 'serious_dating'
    WHEN 'dating' THEN 'serious_dating'
    WHEN 'short_open_long' THEN 'casual_dating'
    WHEN 'casual' THEN 'casual_dating'
    WHEN 'friendship' THEN 'new_connections'
    ELSE dating_intention
  END,
  0
FROM profiles
WHERE dating_intention IS NOT NULL AND dating_intention <> '';

UPDATE profiles SET dating_intention = CASE dating_intention
  WHEN 'long_open_short' THEN 'serious_dating'
  WHEN 'dating' THEN 'serious_dating'
  WHEN 'short_open_long' THEN 'casual_dating'
  WHEN 'casual' THEN 'casual_dating'
  WHEN 'friendship' THEN 'new_connections'
  ELSE dating_intention
END
WHERE dating_intention IS NOT NULL;

UPDATE dating_preferences SET plus_intention = CASE plus_intention
  WHEN 'long_open_short' THEN 'serious_dating'
  WHEN 'dating' THEN 'serious_dating'
  WHEN 'short_open_long' THEN 'casual_dating'
  WHEN 'casual' THEN 'casual_dating'
  WHEN 'friendship' THEN 'new_connections'
  ELSE plus_intention
END
WHERE plus_intention IS NOT NULL;

INSERT OR IGNORE INTO interests (id, slug, label) VALUES
  ('afrobeats', 'afrobeats', 'Afrobeats'),
  ('r_and_b', 'r-and-b', 'R&B'),
  ('hip_hop', 'hip-hop', 'Hip-hop'),
  ('amapiano', 'amapiano', 'Amapiano'),
  ('gospel', 'gospel', 'Gospel'),
  ('jazz', 'jazz', 'Jazz'),
  ('rock', 'rock', 'Rock'),
  ('alternative', 'alternative', 'Alternative'),
  ('clubbing', 'clubbing', 'Clubbing'),
  ('live_music', 'live-music', 'Live music'),
  ('restaurants', 'restaurants', 'Restaurants'),
  ('cafes', 'cafes', 'Cafés'),
  ('festivals', 'festivals', 'Festivals'),
  ('karaoke', 'karaoke', 'Karaoke'),
  ('cooking', 'cooking', 'Cooking'),
  ('reading', 'reading', 'Reading'),
  ('netflix_nights', 'netflix-nights', 'Netflix nights'),
  ('board_games', 'board-games', 'Board games'),
  ('gym', 'gym', 'Gym'),
  ('running', 'running', 'Running'),
  ('swimming', 'swimming', 'Swimming'),
  ('football', 'football', 'Football'),
  ('yoga', 'yoga', 'Yoga'),
  ('cycling', 'cycling', 'Cycling'),
  ('fashion', 'fashion', 'Fashion'),
  ('writing', 'writing', 'Writing'),
  ('design', 'design', 'Design'),
  ('makeup', 'makeup', 'Makeup'),
  ('dancing', 'dancing', 'Dancing'),
  ('foodie', 'foodie', 'Foodie'),
  ('nature', 'nature', 'Nature'),
  ('wellness', 'wellness', 'Wellness'),
  ('cars', 'cars', 'Cars'),
  ('tech', 'tech', 'Tech'),
  ('entrepreneurship', 'entrepreneurship', 'Entrepreneurship'),
  ('volunteering', 'volunteering', 'Volunteering'),
  ('environment', 'environment', 'Environment'),
  ('womens_issues', 'womens-issues', 'Women''s issues'),
  ('lgbtq_community', 'lgbtq-community', 'LGBTQ+ community');
