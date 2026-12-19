#!/usr/bin/env node
// Copies every D1 table (JSONL) and every R2 object from Cloudflare into a backup folder (the private Mosaic-data repository).
// Usage: node scripts/data-backup.mjs <backup-dir>   (env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, optional D1_DATABASE_ID, R2_BUCKET)
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { cloudflareClient, D1_DEFAULT_ID, R2_DEFAULT_BUCKET, EXCLUDED_TABLES, safeKeyPath } from './data-backup-lib.mjs';

const [outDir] = process.argv.slice(2);
if (!outDir) { console.error('Usage: data-backup.mjs <backup-dir>'); process.exit(1); }
const client = cloudflareClient({ token: process.env.CLOUDFLARE_API_TOKEN, account: process.env.CLOUDFLARE_ACCOUNT_ID });
const databaseId = process.env.D1_DATABASE_ID || D1_DEFAULT_ID;
const bucket = process.env.R2_BUCKET || R2_DEFAULT_BUCKET;
mkdirSync(join(outDir, 'd1'), { recursive: true });
mkdirSync(join(outDir, 'r2'), { recursive: true });

const schema = await client.d1(databaseId, "SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type DESC, name");
writeFileSync(join(outDir, 'd1/_schema.sql'), schema.map((s) => s.sql + ';').join('\n') + '\n');
const tables = (await client.d1(databaseId, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name")).map((t) => t.name);
const counts = {};
for (const table of tables) {
  if (EXCLUDED_TABLES.has(table)) continue;
  const lines = [];
  for (let offset = 0; ; offset += 500) {
    const rows = await client.d1(databaseId, 'SELECT * FROM "' + table + '" ORDER BY rowid LIMIT 500 OFFSET ' + offset);
    for (const row of rows) lines.push(JSON.stringify(row));
    if (rows.length < 500) break;
  }
  writeFileSync(join(outDir, 'd1', table + '.jsonl'), lines.join('\n') + (lines.length ? '\n' : ''));
  counts[table] = lines.length;
}

// Objects that were copied once stay in the repository even if they later disappear from R2.
const objects = await client.listObjects(bucket);
let downloaded = 0;
const manifestPath = join(outDir, 'r2/_manifest.json');
const known = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
for (const object of objects) {
  const target = join(outDir, 'r2/files', safeKeyPath(object.key));
  if (known[object.key]?.etag === object.etag && existsSync(target)) continue;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, await client.getObject(bucket, object.key));
  known[object.key] = { size: object.size, etag: object.etag, path: safeKeyPath(object.key) };
  downloaded++;
}
writeFileSync(manifestPath, JSON.stringify(known, null, 1) + '\n');
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), databaseId, bucket, excludedTables: [...EXCLUDED_TABLES], tables: counts, liveObjects: objects.length, keptObjects: Object.keys(known).length }, null, 1) + '\n');
console.log('Backed up ' + Object.keys(counts).length + ' tables (' + Object.values(counts).reduce((a, b) => a + b, 0) + ' rows); R2: ' + downloaded + ' new of ' + objects.length + ' live objects.');
