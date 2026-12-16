ALTER TABLE immogr_discovery_sessions ADD COLUMN IF NOT EXISTS search_run_id uuid;
CREATE INDEX IF NOT EXISTS immogr_discovery_sessions_search_run_idx ON immogr_discovery_sessions(search_run_id) WHERE search_run_id IS NOT NULL;
UPDATE immogr_discovery_sessions SET active=false,last_polled_at=now() WHERE active=true AND COALESCE(last_polled_at,last_user_started_at,created_at)<now()-interval '7 days';
UPDATE immogr_source_crawl_state c SET queue='[]'::jsonb,status='complete',last_polled_at=now(),updated_at=now() WHERE c.status='active' AND NOT EXISTS(SELECT 1 FROM immogr_discovery_sessions s WHERE s.id=c.session_id AND s.active=true);
WITH ranked_items AS (
 SELECT c.session_id,c.source_id,e.value,e.ordinality,row_number() OVER(ORDER BY c.updated_at DESC,c.session_id,c.source_id,e.ordinality) AS global_position
 FROM immogr_source_crawl_state c JOIN immogr_discovery_sessions s ON s.id=c.session_id AND s.active=true
 CROSS JOIN LATERAL jsonb_array_elements(c.queue) WITH ORDINALITY AS e(value,ordinality) WHERE c.status='active'
), rebuilt AS (
 SELECT session_id,source_id,COALESCE(jsonb_agg(value ORDER BY ordinality) FILTER(WHERE global_position<=20000),'[]'::jsonb) AS queue FROM ranked_items GROUP BY session_id,source_id
)
UPDATE immogr_source_crawl_state c SET queue=COALESCE(r.queue,'[]'::jsonb),status=CASE WHEN jsonb_array_length(COALESCE(r.queue,'[]'::jsonb))=0 THEN 'complete' ELSE 'active' END,updated_at=now()
FROM (SELECT c2.session_id,c2.source_id,rebuilt.queue FROM immogr_source_crawl_state c2 LEFT JOIN rebuilt ON rebuilt.session_id=c2.session_id AND rebuilt.source_id=c2.source_id WHERE c2.status='active') r
WHERE c.session_id=r.session_id AND c.source_id=r.source_id;
UPDATE immogr_discovery_sessions s SET active=false,last_polled_at=now()
WHERE s.active=true AND NOT EXISTS(SELECT 1 FROM immogr_source_crawl_state c WHERE c.session_id=s.id AND c.status='active' AND jsonb_array_length(c.queue)>0);
