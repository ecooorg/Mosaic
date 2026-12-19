-- Time-boxed provider benchmark (2026-12-19 .. 2026-12-20): one row per provider, locality and run. Additive.
CREATE TABLE IF NOT EXISTS immogr_provider_benchmark (
  id TEXT PRIMARY KEY,
  ran_at TEXT NOT NULL,
  provider TEXT NOT NULL,
  locality_id TEXT NOT NULL,
  status TEXT NOT NULL,
  failure_code TEXT,
  result_count INTEGER NOT NULL DEFAULT 0,
  new_url_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  urls_json TEXT
);
CREATE INDEX IF NOT EXISTS immogr_provider_benchmark_idx ON immogr_provider_benchmark(provider, ran_at);
