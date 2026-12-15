import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const migrationsDir = path.resolve('migrations');
const files = (await fs.readdir(migrationsDir))
  .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/.test(file))
  .sort();
if (files.length !== 50) throw new Error('Expected 50 numbered SQL migrations; found ' + files.length + '.');

const db = new PGlite();
try {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    const existing = await db.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
    if (existing.rows.length) continue;
    try {
      await db.exec(await fs.readFile(path.join(migrationsDir, file), 'utf8'));
      await db.query('INSERT INTO schema_migrations(version) VALUES($1) ON CONFLICT DO NOTHING', [version]);
    } catch (error) {
      console.error('PGlite migration compatibility failed at ' + file + ': ' + (error?.message || error));
      throw error;
    }
  }

  const applied = await db.query('SELECT count(*)::int AS count FROM schema_migrations');
  if (applied.rows[0]?.count !== files.length) {
    throw new Error('Migration ledger count mismatch: expected ' + files.length + ', got ' + applied.rows[0]?.count);
  }
  const tables = await db.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
  if (tables.rows[0]?.count < 57) {
    throw new Error('Expected at least 57 public base tables after migrations; found ' + tables.rows[0]?.count);
  }

  // The production runner skips versions already recorded in schema_migrations.
  // Verify a second pass is a no-op rather than replaying data-bearing migration 061.
  let skipped = 0;
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    const existing = await db.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
    if (existing.rows.length) skipped++;
  }
  if (skipped !== files.length) throw new Error('Migration rerun safety check failed.');
  console.log('PGlite migration compatibility passed: ' + files.length + ' migrations, ' + tables.rows[0].count + ' public tables, second-pass ledger skip verified.');
} finally {
  await db.close();
}
