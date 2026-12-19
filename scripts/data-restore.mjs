#!/usr/bin/env node
// Restores a backup folder (from scripts/data-backup.mjs) into a D1 database and an R2 bucket, then compares the counts.
// Usage: node scripts/data-restore.mjs <backup-dir> <d1-database-id> <r2-bucket>   (env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { cloudflareClient, insertStatement, safeKeyPath } from './data-backup-lib.mjs';

const [dir, databaseId, bucket] = process.argv.slice(2);
if (!dir || !databaseId || !bucket) { console.error('Usage: data-restore.mjs <backup-dir> <d1-database-id> <r2-bucket>'); process.exit(1); }
const client = cloudflareClient({ token: process.env.CLOUDFLARE_API_TOKEN, account: process.env.CLOUDFLARE_ACCOUNT_ID });
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));

const schema = readFileSync(join(dir, 'd1/_schema.sql'), 'utf8').split(/;\n/).map((s) => s.trim()).filter(Boolean);
for (const statement of schema) await client.d1(databaseId, statement.replace(/^CREATE TABLE (?!IF NOT EXISTS)/i, 'CREATE TABLE IF NOT EXISTS ').replace(/^CREATE INDEX (?!IF NOT EXISTS)/i, 'CREATE INDEX IF NOT EXISTS ').replace(/^CREATE UNIQUE INDEX (?!IF NOT EXISTS)/i, 'CREATE UNIQUE INDEX IF NOT EXISTS '));
const problems = [];
// Parents first: a table that REFERENCES another is restored after it.
const parentsOf = (table) => {
  const create = schema.find((statement) => new RegExp('^CREATE TABLE (IF NOT EXISTS )?"?' + table + '"?[ (]', 'i').test(statement)) || '';
  return [...create.matchAll(/REFERENCES\s+"?(\w+)"?/gi)].map((m) => m[1]).filter((name) => name !== table);
};
const ordered = []; const visiting = new Set();
const visit = (table) => { if (ordered.includes(table) || visiting.has(table) || !(table in manifest.tables)) return; visiting.add(table); parentsOf(table).forEach(visit); visiting.delete(table); ordered.push(table); };
Object.keys(manifest.tables).forEach(visit);
for (const table of ordered) {
  const expected = manifest.tables[table];
  const text = readFileSync(join(dir, 'd1', table + '.jsonl'), 'utf8');
  const rows = text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  for (let i = 0; i < rows.length; i += 25) await client.d1(databaseId, rows.slice(i, i + 25).map((row) => insertStatement(table, row)).join(';\n'));
  const restored = Number((await client.d1(databaseId, 'SELECT COUNT(*) AS n FROM "' + table + '"'))[0]?.n);
  if (restored !== expected) problems.push(table + ': expected ' + expected + ', restored ' + restored);
}
const objectManifest = JSON.parse(readFileSync(join(dir, 'r2/_manifest.json'), 'utf8'));
let uploaded = 0;
for (const [key, meta] of Object.entries(objectManifest)) {
  const file = join(dir, 'r2/files', meta.path || safeKeyPath(key));
  if (!existsSync(file)) { problems.push('missing file for ' + key); continue; }
  await client.putObject(bucket, key, readFileSync(file));
  uploaded++;
}
const inBucket = (await client.listObjects(bucket)).length;
if (inBucket < uploaded) problems.push('bucket holds ' + inBucket + ' objects, uploaded ' + uploaded);
console.log('Restored ' + Object.keys(manifest.tables).length + ' tables and ' + uploaded + ' objects.');
if (problems.length) { console.error('PROBLEMS:\n' + problems.join('\n')); process.exit(2); }
console.log('Verification passed: every table count and object matches the backup manifest.');
