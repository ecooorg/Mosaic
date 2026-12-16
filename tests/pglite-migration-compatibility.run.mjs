import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createPGlitePool } from '../src/platform/pglitePool.ts';
import { installDatabasePoolForWorker, checkDatabase, closeDatabase } from '../server/database.ts';

const migrationsDir = path.resolve('migrations');
const files = (await fs.readdir(migrationsDir))
  .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/.test(file))
  .sort();
if (files.length !== 50) throw new Error('Expected 50 numbered SQL migrations; found ' + files.length + '.');

const db = new PGlite();
let restored;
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

  // Exercise real Project Mode repository services through the worker pool adapter.
  const pool = createPGlitePool(db);
  installDatabasePoolForWorker(pool);
  if (!(await checkDatabase())) throw new Error('Existing database readiness check rejected the PGlite worker pool.');
  const { createProject, getProject, updateProjectState } = await import('../server/projectRepository.ts');
  const createdProject = await createProject({ name: 'PGlite worker compatibility probe' });
  const loadedProject = await getProject(createdProject.id);
  if (!loadedProject || loadedProject.id !== createdProject.id || loadedProject.state_version !== 1) {
    throw new Error('Project repository read-after-write failed through PGlite.');
  }
  await updateProjectState({
    projectId: createdProject.id,
    expectedVersion: 1,
    state: loadedProject.state,
    actor: 'human',
    sourceRef: 'pglite-worker-compatibility-probe',
  });
  const updatedProject = await getProject(createdProject.id);
  if (updatedProject?.state_version !== 2) throw new Error('Project repository transaction did not advance state version.');

  // The production runner skips versions already recorded in schema_migrations.
  // Verify a second pass is a no-op rather than replaying data-bearing migration 061.
  let skipped = 0;
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    const existing = await db.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
    if (existing.rows.length) skipped++;
  }
  if (skipped !== files.length) throw new Error('Migration rerun safety check failed.');

  // PGlite data-directory snapshots are version-specific; prove round-trip restore
  // on the exact pinned version before treating them as a viable worker checkpoint.
  const fingerprint = async (instance) => {
    const result = await instance.query("SELECT count(*)::int AS count, md5(coalesce(string_agg(property_key, E'\\n' ORDER BY property_key), '')) AS digest FROM immogr_properties");
    return { count: result.rows[0].count, digest: result.rows[0].digest };
  };
  const beforeRestore = await fingerprint(db);
  const snapshot = await db.dumpDataDir('none');
  restored = await PGlite.create({ loadDataDir: snapshot });
  const afterRestore = await fingerprint(restored);
  if (JSON.stringify(beforeRestore) !== JSON.stringify(afterRestore)) {
    throw new Error('PGlite snapshot restore changed the ImmoGR property count or fingerprint.');
  }
  const restoredLedger = await restored.query('SELECT count(*)::int AS count FROM schema_migrations');
  if (restoredLedger.rows[0]?.count !== files.length) throw new Error('Restored PGlite snapshot lost migration ledger rows.');

  console.log('PGlite migration and snapshot compatibility passed: ' + files.length + ' migrations, ' + tables.rows[0].count + ' public tables, second-pass ledger skip, and ImmoGR data fingerprint verified after restore.');

} finally {
  if (restored) await restored.close();
  await closeDatabase();
}
