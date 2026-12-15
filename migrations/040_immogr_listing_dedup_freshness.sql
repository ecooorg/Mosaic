-- Cross-source identity, freshness state and current qualification/extraction vocabulary for ImmoGR.
ALTER TABLE immogr_listings ADD COLUMN IF NOT EXISTS dedup_key text;
ALTER TABLE immogr_listings ADD COLUMN IF NOT EXISTS last_checked_at timestamptz;
ALTER TABLE immogr_listings ADD COLUMN IF NOT EXISTS availability_state text NOT NULL DEFAULT 'unknown';

ALTER TABLE immogr_listings DROP CONSTRAINT IF EXISTS immogr_listings_availability_state_check;
ALTER TABLE immogr_listings ADD CONSTRAINT immogr_listings_availability_state_check
  CHECK (availability_state IN ('unknown','observed','unavailable'));

ALTER TABLE immogr_listings DROP CONSTRAINT IF EXISTS immogr_listings_qualification_state_check;
ALTER TABLE immogr_listings ADD CONSTRAINT immogr_listings_qualification_state_check
  CHECK (qualification_state IN ('candidate','qualified','qualified_candidate','rejected','needs_review'));

ALTER TABLE immogr_evidence DROP CONSTRAINT IF EXISTS immogr_evidence_extraction_method_check;
ALTER TABLE immogr_evidence ADD CONSTRAINT immogr_evidence_extraction_method_check
  CHECK (extraction_method IN ('structured_data','microdata','structured_data+microdata','source_adapter','deterministic_parser','llm_interpretation','human_review'));

CREATE INDEX IF NOT EXISTS immogr_listings_dedup_key_idx ON immogr_listings (dedup_key) WHERE dedup_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS immogr_listings_last_checked_idx ON immogr_listings (last_checked_at DESC);
