PRAGMA foreign_keys = ON;

INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES
  ('product_onboarding_min_interests', '5', unixepoch(), 'migration'),
  ('product_onboarding_max_interests', '8', unixepoch(), 'migration'),
  ('product_onboarding_interest_ids', '["afrobeats","r_and_b","hip_hop","amapiano","gospel","jazz","rock","alternative","clubbing","live_music","restaurants","cafes","festivals","karaoke","movies","gaming","cooking","reading","netflix_nights","board_games","gym","running","hiking","swimming","football","yoga","cycling","photography","fashion","art","writing","design","makeup","dancing","travel","foodie","nature","wellness","cars","tech","entrepreneurship","volunteering","environment","womens_issues","lgbtq_community"]', unixepoch(), 'migration'),
  ('product_onboarding_intention_ids', '["life_partner","long_term","serious_dating","casual_dating","intimacy_no_commitment","new_connections","figuring_out"]', unixepoch(), 'migration'),
  ('product_onboarding_default_intention', 'long_term', unixepoch(), 'migration')
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
