import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Cloudflare staging worker exposes health only and never pretends product routes work', () => {
  const worker = read('../cloudflare/worker/src/index.ts');
  const deployed = read('../cloudflare/worker/worker.js');
  assert.match(worker, /url\.pathname === "\/health"/);
  assert.match(worker, /not_implemented/);
  assert.match(worker, /message\.retry/);
  assert.ok(deployed.includes('/health'));
  assert.ok(deployed.includes('ROUTE_NOT_IMPLEMENTED'));
  assert.match(deployed, /authenticateGitHub/);
  assert.match(deployed, /env\.AI\.run/);
  assert.match(deployed, /INSERT INTO projects/);
  assert.doesNotMatch(worker, /message\.ack\(\).*task_completed/s);
  for (const workspace of ['simple', 'expert', 'architect', 'immogr']) assert.ok(worker.includes(workspace));
});

test('D1 initial migration defines isolated identity, task, event and project records', () => {
  const sql = read('../cloudflare/migrations/0001_initial.sql');
  for (const table of ['users', 'sessions', 'tasks', 'task_events', 'projects', 'approvals']) {
    assert.match(sql, new RegExp('CREATE TABLE IF NOT EXISTS ' + table + '\\b'));
  }
  assert.match(sql, /UNIQUE\(owner_id, idempotency_key\)/);
  assert.match(sql, /CHECK \(workspace IN \('simple', 'expert', 'architect', 'immogr'\)\)/);
  assert.match(sql, /FOREIGN KEY|REFERENCES/);
});

test('Cloudflare scaffold explicitly keeps existing BiForge and legacy workers isolated', () => {
  const readme = read('../cloudflare/worker/README.md');
  assert.match(readme, /not wired to production traffic/);
  assert.match(readme, /biforge.*not modified/i);
  assert.match(readme, /aether-chat-api.*not modified/i);
});
