-- Hand-off coding tasks (the person writes the code elsewhere) and owner-scoped diagnostic events.
CREATE TABLE IF NOT EXISTS project_code_tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('WAITING_HUMAN','FAILED')),
  status_reason TEXT,
  package_hash TEXT NOT NULL,
  package_md TEXT NOT NULL,
  package_approved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id, owner_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS project_code_tasks_owner_idx ON project_code_tasks(owner_id, project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS diagnostic_events (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  at TEXT NOT NULL,
  level TEXT NOT NULL,
  component TEXT NOT NULL,
  event TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  request_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS diagnostic_events_owner_idx ON diagnostic_events(owner_id, at DESC);
