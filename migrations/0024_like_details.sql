-- What a like pointed at: one of the recipient's photos or prompts.
-- Both columns stay NULL for a plain like of the whole profile.
ALTER TABLE likes ADD COLUMN liked_kind TEXT CHECK (liked_kind IS NULL OR liked_kind IN ('photo', 'prompt'));
ALTER TABLE likes ADD COLUMN liked_ref TEXT;
