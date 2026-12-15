CREATE TABLE IF NOT EXISTS immogr_scheduled_source_monitor_state (
  monitor_id text PRIMARY KEY,
  next_source_index integer NOT NULL DEFAULT 0,
  tick_count bigint NOT NULL DEFAULT 0,
  last_source_id text,
  last_request_id uuid,
  last_status text,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS immogr_scheduled_source_monitor_runs (
  request_id uuid PRIMARY KEY REFERENCES immogr_discovery_sessions(id) ON DELETE CASCADE,
  source_id text NOT NULL,
  locality_ids text[] NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','active','completed','failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  last_polled_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  diagnostics jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS immogr_scheduled_source_monitor_runs_pending_idx
  ON immogr_scheduled_source_monitor_runs(status,started_at);
CREATE INDEX IF NOT EXISTS immogr_scheduled_source_monitor_runs_source_idx
  ON immogr_scheduled_source_monitor_runs(source_id,started_at DESC);
