-- Health of web search providers for the ImmoGR discovery rotation. Additive: no existing table is changed.
CREATE TABLE IF NOT EXISTS immogr_provider_health (
  provider TEXT PRIMARY KEY,
  cooldown_until TEXT,
  last_status TEXT,
  last_error TEXT,
  ok_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
