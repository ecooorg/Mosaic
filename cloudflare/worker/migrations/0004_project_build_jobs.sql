CREATE TABLE IF NOT EXISTS project_build_jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL,
  constraints_text TEXT NOT NULL DEFAULT '',
  approved_brief TEXT NOT NULL DEFAULT '',
  user_notes TEXT NOT NULL DEFAULT '',
  base_job_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued','running','done','failed','cancelled')),
  attempt INTEGER NOT NULL DEFAULT 0,
  outcome TEXT,
  goal_implemented INTEGER NOT NULL DEFAULT 0,
  stack TEXT,
  files_json TEXT NOT NULL DEFAULT '[]',
  artifact_id TEXT,
  report_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT NOT NULL DEFAULT '{}',
  error_code TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS project_build_jobs_owner_idx ON project_build_jobs(owner_id,project_id,created_at DESC);
CREATE INDEX IF NOT EXISTS project_build_jobs_status_idx ON project_build_jobs(status,updated_at);
