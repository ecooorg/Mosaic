-- Persist every discovered ImmoGR URL independently of page acquisition.
ALTER TABLE immogr_listings
  ADD COLUMN IF NOT EXISTS listing_title text,
  ADD COLUMN IF NOT EXISTS discovery_snippet text,
  ADD COLUMN IF NOT EXISTS discovery_source_id text,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_run_id uuid REFERENCES immogr_runs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS immogr_listings_publication_sort_idx
  ON immogr_listings (COALESCE(published_at, first_seen_at) DESC, first_seen_at DESC);
CREATE INDEX IF NOT EXISTS immogr_listings_last_run_idx
  ON immogr_listings (last_run_id);


-- Recover cards from earlier saved browser snapshots so prior searches remain in the feed.
INSERT INTO immogr_listings
  (canonical_url,category,locality_id,property_type,owner_class,price_period,qualification_state,
   availability_state,first_seen_at,last_seen_at,listing_title,discovery_source_id,last_run_id)
SELECT DISTINCT ON (canonical_url)
  canonical_url,'direct_rental',
  CASE WHEN canonical_url ILIKE '%chur%' THEN 'chur' ELSE NULL END,
  'unknown','unknown','unknown','needs_review','unknown',
  COALESCE(r.started_at,u.captured_at),u.captured_at,
  NULLIF(left(card->>'title',180),''),
  CASE
    WHEN canonical_url ILIKE '%flatli.ch%' THEN 'flatli'
    WHEN canonical_url ILIKE '%homegate.ch%' THEN 'homegate'
    WHEN canonical_url ILIKE '%immoscout24.ch%' THEN 'immoscout24'
    WHEN canonical_url ILIKE '%lookmove.ch%' THEN 'lookmove_portal'
    ELSE NULL
  END,
  u.run_id
FROM immogr_ui_snapshots u
JOIN immogr_runs r ON r.id=u.run_id
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(u.snapshot #> '{results,visibleCards}','[]'::jsonb)) card
CROSS JOIN LATERAL (
  SELECT regexp_replace(regexp_replace(card->>'url','[?#].*$',''),'/+$','') AS canonical_url
) normalized
WHERE normalized.canonical_url ~ '^https://'
  AND (normalized.canonical_url ~* '/(rent|mieten|location|affitto)(/|$)'
       OR normalized.canonical_url ~* '/(listing|detail|property|object)(/|$)')
  AND normalized.canonical_url !~* '/(buy|kaufen|acheter|vendita)(/|$)'
ORDER BY canonical_url,u.captured_at DESC
ON CONFLICT (canonical_url) DO UPDATE SET
  listing_title=COALESCE(immogr_listings.listing_title,EXCLUDED.listing_title),
  discovery_source_id=COALESCE(immogr_listings.discovery_source_id,EXCLUDED.discovery_source_id),
  last_run_id=COALESCE(immogr_listings.last_run_id,EXCLUDED.last_run_id);
