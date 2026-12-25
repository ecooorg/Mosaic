-- Listing pages the Owner opened and saved by hand (docs/IMMOGR_ARCHITECTURE.md, manual page capture).
CREATE TABLE IF NOT EXISTS immogr_captures (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  listing_key TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  page_text TEXT NOT NULL DEFAULT '',
  fields_json TEXT NOT NULL DEFAULT '{}',
  captured_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS immogr_captures_key_idx ON immogr_captures(listing_key, captured_at);
