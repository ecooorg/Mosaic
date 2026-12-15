ALTER TABLE immogr_source_crawl_state ADD COLUMN IF NOT EXISTS last_outcome jsonb NOT NULL DEFAULT '{}'::jsonb;
