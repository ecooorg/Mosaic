ALTER TABLE immogr_discovery_sessions ADD COLUMN IF NOT EXISTS last_user_started_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS immogr_discovery_sessions_user_started_idx ON immogr_discovery_sessions(active,last_user_started_at DESC);
