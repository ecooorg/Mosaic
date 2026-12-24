#!/usr/bin/env node
// Proves the GitHub backup can rebuild the system: restores it into a temporary D1 database and R2 bucket, verifies, then deletes both.
// Usage: node scripts/data-restore-rehearsal.mjs <backup-dir>
import { spawnSync } from 'node:child_process';
import { cloudflareClient, fetchWithRetry } from './data-backup-lib.mjs';

const [dir] = process.argv.slice(2);
if (!dir) { console.error('Usage: data-restore-rehearsal.mjs <backup-dir>'); process.exit(1); }
const client = cloudflareClient({ token: process.env.CLOUDFLARE_API_TOKEN, account: process.env.CLOUDFLARE_ACCOUNT_ID });
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6);
const dbName = 'mosaic-restore-rehearsal-' + stamp, bucket = 'mosaic-restore-rehearsal-' + stamp;
let databaseId = '', bucketCreated = false, status = 1;
try {
  databaseId = (await client.json('/d1/database', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: dbName }) })).result.uuid;
  await client.json('/r2/buckets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: bucket }) });
  bucketCreated = true;
  const run = spawnSync('node', ['scripts/data-restore.mjs', dir, databaseId, bucket], { stdio: 'inherit', env: process.env });
  status = run.status ?? 1;
} finally {
  try { if (bucketCreated) { for (const o of await client.listObjects(bucket)) await client.deleteObject(bucket, o.key); await client.json('/r2/buckets/' + bucket, { method: 'DELETE' }, fetchWithRetry); } } catch (e) { console.error('Cleanup of bucket failed: ' + e.message); status = status || 3; }
  try { if (databaseId) await client.json('/d1/database/' + databaseId, { method: 'DELETE' }, fetchWithRetry); } catch (e) { console.error('Cleanup of database failed: ' + e.message); status = status || 3; }
}
console.log(status === 0 ? 'Rehearsal passed; temporary resources were deleted.' : 'Rehearsal FAILED with status ' + status);
process.exit(status);
