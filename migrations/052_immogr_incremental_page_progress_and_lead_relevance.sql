-- Incremental, URL-keyed crawl diagnostics. One row per visited/seeded page per session/source.
CREATE TABLE IF NOT EXISTS immogr_discovery_page_progress (
  session_id uuid NOT NULL REFERENCES immogr_discovery_sessions(id) ON DELETE CASCADE,
  source_id text NOT NULL,
  canonical_url text NOT NULL,
  status text NOT NULL CHECK(status IN ('queued','retrieved','failed','timeout')),
  page_type text NOT NULL DEFAULT 'unknown',
  http_status integer,
  pages_visited integer NOT NULL DEFAULT 0,
  candidate_count integer NOT NULL DEFAULT 0,
  links_queued integer NOT NULL DEFAULT 0,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id,source_id,canonical_url)
);
CREATE INDEX IF NOT EXISTS immogr_discovery_page_progress_updated_idx
  ON immogr_discovery_page_progress(session_id,source_id,last_seen_at DESC);
CREATE INDEX IF NOT EXISTS immogr_discovery_page_progress_status_idx
  ON immogr_discovery_page_progress(session_id,status,last_seen_at DESC);

-- Retire obvious non-listing noise from earlier broad discovery runs without touching evidence-backed detail pages.
UPDATE immogr_discovery_leads
SET status='rejected',updated_at=now()
WHERE status='unverified'
  AND (
    locality_id IS NULL
    OR canonical_url ~* '^https?://[^/]+/?([?#].*)?$'
    OR canonical_url ~* 'facebook\.com/(profile\.php|user\.php|people/|[0-9]{6,})([/?#]|$)'
  );

UPDATE immogr_listings l
SET qualification_state='rejected',updated_at=now()
WHERE l.qualification_state IN ('needs_review','qualified_candidate')
  AND (
    l.canonical_url ~* '^https?://[^/]+/?([?#].*)?$'
    OR l.canonical_url ~* 'facebook\.com/(profile\.php|user\.php|people/|[0-9]{6,})([/?#]|$)'
  )
  AND NOT EXISTS (
    SELECT 1 FROM immogr_evidence e
    WHERE e.listing_id=l.id
      AND (e.field_name IN ('locality','address') OR e.quote ~* '(Chur|Tschiertschen|Graubünden|Grisons)')
  );
