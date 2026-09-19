PRAGMA foreign_keys = ON;

CREATE TABLE admin_accounts (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('moderator','admin')),
  display_name TEXT,
  disabled_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Preserve any admin roles that were previously attached to normal TUNU users.
INSERT OR IGNORE INTO admin_accounts (email, role, created_at, updated_at)
SELECT lower(u.email), ar.role, ar.created_at, unixepoch()
FROM admin_roles ar
JOIN users u ON u.id = ar.user_id
WHERE u.email IS NOT NULL AND trim(u.email) <> '';

ALTER TABLE moderation_actions
ADD COLUMN actor_email TEXT;

CREATE INDEX idx_admin_accounts_role
ON admin_accounts(role, disabled_at);

CREATE INDEX idx_moderation_actions_actor_email
ON moderation_actions(actor_email, created_at DESC);
