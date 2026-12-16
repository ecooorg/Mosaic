CREATE TABLE IF NOT EXISTS immogr_ui_snapshots (
  run_id uuid PRIMARY KEY REFERENCES immogr_runs(id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT immogr_ui_snapshots_size_check CHECK (pg_column_size(snapshot) <= 65536)
);

CREATE INDEX IF NOT EXISTS immogr_ui_snapshots_captured_at_idx
  ON immogr_ui_snapshots (captured_at DESC);
