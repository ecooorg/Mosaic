import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createPGlitePool } from '../src/platform/pglitePool.ts';

test('PGlite pool adapter supports parameterized pool queries and node-postgres query config', async () => {
  const db = new PGlite();
  const pool = createPGlitePool(db);
  await pool.query('CREATE TABLE adapter_items (id integer PRIMARY KEY, label text NOT NULL)');
  await pool.query({ text: 'INSERT INTO adapter_items(id,label) VALUES($1,$2)', values: [1, 'Grüezi'] });
  const result = await pool.query('SELECT id,label FROM adapter_items WHERE id=$1', [1]);
  assert.deepEqual(result.rows, [{ id: 1, label: 'Grüezi' }]);
  assert.equal(result.rowCount, 1);
  await pool.end();
  await assert.rejects(() => pool.query('SELECT 1'), /pool is closed/);
});

test('PGlite pool adapter serializes a transaction against concurrent pool queries', async () => {
  const db = new PGlite();
  const pool = createPGlitePool(db);
  await pool.query('CREATE TABLE adapter_tx (id integer PRIMARY KEY)');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO adapter_tx(id) VALUES($1)', [7]);
    let outsideFinished = false;
    const outside = pool.query('SELECT count(*)::int AS count FROM adapter_tx')
      .then((result) => { outsideFinished = true; return result; });
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(outsideFinished, false, 'pool.query must wait while a client transaction owns the single connection');
    await client.query('COMMIT');
    client.release();
    const result = await outside;
    assert.equal(result.rows[0].count, 1);
  } finally {
    client.release();
    await pool.end();
  }
});

test('PGlite pool adapter rolls back an aborted client transaction', async () => {
  const db = new PGlite();
  const pool = createPGlitePool(db);
  await pool.query('CREATE TABLE adapter_rollback (id integer PRIMARY KEY)');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO adapter_rollback(id) VALUES($1)', [9]);
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  const result = await pool.query('SELECT count(*)::int AS count FROM adapter_rollback');
  assert.equal(result.rows[0].count, 0);
  await pool.end();
});
