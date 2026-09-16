PRAGMA foreign_keys = ON;

CREATE TABLE conversation_typing (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(conversation_id, user_id)
);

CREATE INDEX idx_conversation_typing_expires ON conversation_typing(expires_at);
