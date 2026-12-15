#!/usr/bin/env node
/**
 * Verify generated inventories are structurally current and cover all route/migration sources.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const genDir = path.join(root, 'docs');
const required = ['generated-route-inventory.json', 'generated-env-inventory.json', 'generated-migration-inventory.json'];
const errors = [];
const loaded = {};

for (const name of required) {
  const full = path.join(genDir, name);
  if (!fs.existsSync(full)) {
    errors.push('missing docs/' + name + ' — run npm run docs:generate');
    continue;
  }
  try { loaded[name] = JSON.parse(fs.readFileSync(full, 'utf8')); }
  catch (e) { errors.push(name + ': invalid JSON (' + e.message + ')'); continue; }
  if (typeof loaded[name].count !== 'number' || loaded[name].count < 0) errors.push(name + ': missing or invalid count');
}

const routes = loaded['generated-route-inventory.json'];
if (routes) {
  if (!Array.isArray(routes.routes) || routes.routes.length === 0) errors.push('generated-route-inventory.json: expected non-empty routes[]');
  else if (routes.count !== routes.routes.length) errors.push('generated-route-inventory.json: count does not match routes.length');
  if (!routes.sourceFiles?.includes('server/immogr/index.ts')) errors.push('generated-route-inventory.json: missing ImmoGR route module');
  if (!routes.routes?.some((r) => r.path === '/api/immogr/localities')) errors.push('generated-route-inventory.json: missing ImmoGR locality route');
}
const env = loaded['generated-env-inventory.json'];
if (env) {
  if (!Array.isArray(env.variables) || env.variables.length === 0) errors.push('generated-env-inventory.json: expected non-empty variables[]');
  else if (env.count !== env.variables.length) errors.push('generated-env-inventory.json: count does not match variables.length');
  if (!env.variables?.some((v) => v.name === 'DATABASE_URL')) errors.push('generated-env-inventory.json: missing DATABASE_URL');
}
const migrations = loaded['generated-migration-inventory.json'];
if (migrations) {
  if (!Array.isArray(migrations.migrations) || migrations.migrations.length === 0) errors.push('generated-migration-inventory.json: expected non-empty migrations[]');
  else if (migrations.count !== migrations.migrations.length) errors.push('generated-migration-inventory.json: count does not match migrations.length');
  if (!migrations.migrations?.some((m) => m.file === 'migrations/061_restore_immogr_incomplete_research_leads.sql')) {
    errors.push('generated-migration-inventory.json: missing latest ImmoGR data migration');
  }
}

if (errors.length) {
  console.error('docs:check inventories FAILED');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('docs:check inventories OK');
for (const name of required) console.log('  ' + name + ': count=' + loaded[name].count);
