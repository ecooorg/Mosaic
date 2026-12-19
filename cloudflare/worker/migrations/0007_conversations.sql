-- Copies of the dialogues kept in the browser (Simple, Expert, Project chat) so they reach the nightly GitHub backup.
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  workspace TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, id)
);
CREATE INDEX IF NOT EXISTS idx_conversations_owner_updated ON conversations(owner_id, updated_at DESC);
