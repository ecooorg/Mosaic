-- Move legacy UI-snapshot backfills out of the listings table into the unverified discovery queue.
WITH snapshot_backfills AS (
  SELECT l.id,l.last_run_id,l.discovery_source_id,l.canonical_url,l.locality_id,
         COALESCE(NULLIF(l.listing_title,''),l.canonical_url) AS page_title,
         COALESCE(NULLIF(l.discovery_snippet,''),concat_ws(' · ',l.locality_id,l.listing_title)) AS snippet
  FROM immogr_listings l
  WHERE l.qualification_state='needs_review'
    AND l.last_run_id IS NOT NULL
    AND l.property_type='unknown'
    AND l.price_period='unknown'
    AND l.monthly_rent_chf IS NULL
    AND NOT EXISTS (SELECT 1 FROM immogr_evidence e WHERE e.listing_id=l.id)
    AND EXISTS (
      SELECT 1 FROM immogr_ui_snapshots u
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(u.snapshot #> '{results,visibleCards}','[]'::jsonb)) card
      WHERE u.run_id=l.last_run_id
        AND regexp_replace(regexp_replace(card->>'url','[?#].*$',''),'/+$','')=l.canonical_url
    )
)
INSERT INTO immogr_discovery_leads
  (run_id,discovery_request_id,source_id,canonical_url,page_title,snippet,locality_id,discovery_stage,status)
SELECT last_run_id,last_run_id,discovery_source_id,canonical_url,page_title,snippet,
       CASE WHEN EXISTS (SELECT 1 FROM immogr_localities loc WHERE loc.locality_id=snapshot_backfills.locality_id) THEN locality_id ELSE NULL END,
       'historical_snapshot_import','unverified'
FROM snapshot_backfills
ON CONFLICT (discovery_request_id,canonical_url) DO NOTHING;

UPDATE immogr_listings l
SET qualification_state='rejected', updated_at=now()
WHERE l.qualification_state='needs_review'
  AND l.last_run_id IS NOT NULL
  AND l.property_type='unknown'
  AND l.price_period='unknown'
  AND l.monthly_rent_chf IS NULL
  AND NOT EXISTS (SELECT 1 FROM immogr_evidence e WHERE e.listing_id=l.id)
  AND EXISTS (
    SELECT 1 FROM immogr_ui_snapshots u
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(u.snapshot #> '{results,visibleCards}','[]'::jsonb)) card
    WHERE u.run_id=l.last_run_id
      AND regexp_replace(regexp_replace(card->>'url','[?#].*$',''),'/+$','')=l.canonical_url
  );
