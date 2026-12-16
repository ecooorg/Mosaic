-- Stop the known pathological crawl session reported in audit301126.md.
UPDATE immogr_discovery_sessions
SET active = false, last_polled_at = now()
WHERE id = '5e19c6d4-4459-4f73-b5c6-6b915fef59dc'::uuid;

UPDATE immogr_source_crawl_state
SET queue = '[]'::jsonb, status = 'complete', last_polled_at = now(), updated_at = now()
WHERE session_id = '5e19c6d4-4459-4f73-b5c6-6b915fef59dc'::uuid;
