-- Private, unfinished answers. Completion still goes through the shared profile service.
CREATE TABLE IF NOT EXISTS onboarding_drafts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  answers_json TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 12),
  updated_at INTEGER NOT NULL
);
