CREATE TABLE IF NOT EXISTS immogr_discovery_evidence(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 discovery_lead_id uuid NOT NULL REFERENCES immogr_discovery_leads(id) ON DELETE CASCADE,
 field_name text NOT NULL DEFAULT 'snippet',
 quote text NOT NULL,
 source_url text NOT NULL,
 evidence_kind text NOT NULL DEFAULT 'search_snippet' CHECK(evidence_kind IN ('search_snippet','public_feed_excerpt')),
 verification_state text NOT NULL DEFAULT 'unverified' CHECK(verification_state IN ('unverified','verified','rejected')),
 observed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(discovery_lead_id,field_name)
);
CREATE INDEX IF NOT EXISTS immogr_discovery_evidence_lead_idx ON immogr_discovery_evidence(discovery_lead_id,observed_at DESC);
