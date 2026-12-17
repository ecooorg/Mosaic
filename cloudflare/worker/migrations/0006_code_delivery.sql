-- Returned results of coding tasks. Additive: existing tables and rows are not changed.
CREATE TABLE IF NOT EXISTS project_code_delivery (
  code_task_id TEXT PRIMARY KEY REFERENCES project_code_tasks(id) ON DELETE CASCADE,
  package_json TEXT NOT NULL,
  state_json TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
