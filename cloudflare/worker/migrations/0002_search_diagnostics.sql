-- Bounded, privacy-preserving web-search diagnostics.
-- Never store prompts, model replies, credentials, or user identifiers.
CREATE TABLE IF NOT EXISTS search_diagnostics (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  workspace TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  failure_code TEXT,
  duration_ms INTEGER,
  search_duration_ms INTEGER,
  query_hash TEXT,
  query_length INTEGER NOT NULL DEFAULT 0,
  result_count INTEGER NOT NULL DEFAULT 0,
  sources_json TEXT NOT NULL DEFAULT '[]',
  answer_length INTEGER NOT NULL DEFAULT 0,
  answer_link_count INTEGER NOT NULL DEFAULT 0,
  verified_link_count INTEGER NOT NULL DEFAULT 0,
  unsupported_link_count INTEGER NOT NULL DEFAULT 0,
  answer_date_claim_count INTEGER NOT NULL DEFAULT 0,
  source_date_count INTEGER NOT NULL DEFAULT 0,
  model TEXT,
  fallback_used INTEGER NOT NULL DEFAULT 0,
  citation_repair_attempted INTEGER NOT NULL DEFAULT 0,
  citation_repair_succeeded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_search_diagnostics_created ON search_diagnostics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_diagnostics_request ON search_diagnostics(request_id);
