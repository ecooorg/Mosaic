#!/usr/bin/env node
/**
 * Phase 4 (p77) — generate route / env / migration inventories from source.
 * Static analysis only. Deterministic (stable sort). Does not invent product facts.
 *
 * Output (under docs/):
 *   route-inventory.json
 *   env-inventory.json
 *   migration-inventory.json
 *
 * Usage:
 *   node scripts/docsGenerateInventories.mjs
 *   npm run docs:generate
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs');

const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-server', '.git', 'artifacts', 'coverage']);

function walkTs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') && ent.name !== '.') continue;
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTs(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(ent.name) && !ent.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function rel(p) {
  return path.relative(root, p).replace(/\\/g, '/');
}

/** Expert stage registrations: app.METHOD('path' */
const STAGE_ROUTE_RE = /\bapp\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g;
const WORKER = 'cloudflare/worker/worker.js';
const STAGES = 'server/expertStages.ts';

/** Routes of the Cloudflare Worker, read from its dispatch conditions (one condition per source line). */
function workerRoutes(text) {
  const found = [];
  for (const line of text.split('\n')) {
    const methods = [...line.matchAll(/(?:request\.)?method\s*===\s*"([A-Z]+)"/g)].map((m) => m[1]);
    const add = (route) => { for (const method of methods.length ? new Set(methods) : ['ALL']) found.push({ method, path: route, file: WORKER }); };
    if (/^\s*(?:\} else )?if \(/.test(line)) {
      for (const m of line.matchAll(/url\.pathname === "([^"]+)"/g)) add(m[1]);
      for (const m of line.matchAll(/(?<![\w.])path === "([^"]+)"/g)) add('/api/' + m[1]);
    }
    if (!/^\s*(?:if\(|const is\w+=)/.test(line) || !methods.length || line.includes('&&false)')) continue;
    if (line.includes('!parts.length')) { add('/api/projects'); continue; }
    const condition = line.split('{')[0].split('return')[0];
    const literals = [...condition.matchAll(/parts\[(\d)\]==="([^"]+)"/g)];
    if (!literals.length && !/parts\.length===1/.test(condition)) continue;
    const length = Number((condition.match(/parts\.length===(\d)/) || [])[1] || 0);
    const segments = Array.from({ length: Math.max(length, ...literals.map((m) => Number(m[1]) + 1)) }, (_, i) => (i ? ':id' + i : ':projectId'));
    for (const m of literals) segments[Number(m[1])] = m[2];
    // Conditions nested in the artifact block name only the last segment.
    if (/parts\[3\]==="(?:versions|inspect|download)"/.test(condition)) segments[1] = 'artifacts';
    add('/api/projects/' + segments.join('/'));
  }
  return found;
}

function collectRoutes() {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const all = workerRoutes(read(WORKER));
  for (const m of read(STAGES).matchAll(STAGE_ROUTE_RE)) all.push({ method: m[1].toUpperCase(), path: m[2], file: STAGES });
  const unique = [...new Map(all.map((r) => [r.method + ' ' + r.path, r])).values()];
  // ALL is only informative when no condition names the method.
  const routes = unique.filter((r) => r.method !== 'ALL' || !unique.some((o) => o.path === r.path && o.method !== 'ALL'));
  routes.sort((a, b) => {
    const c = a.path.localeCompare(b.path);
    if (c !== 0) return c;
    return a.method.localeCompare(b.method) || a.file.localeCompare(b.file);
  });
  return {
    generatedAt: null, // filled below
    generator: 'scripts/docsGenerateInventories.mjs',
    sourceFiles: [...new Set(routes.map((r) => r.file))].sort(),
    count: routes.length,
    routes,
  };
}

/** process.env.NAME and process.env['NAME'] / process.env["NAME"] */
const ENV_DOT_RE = /process\.env\.([A-Z][A-Z0-9_]*)/g;
const ENV_BRACKET_RE = /process\.env\[\s*['"]([A-Z][A-Z0-9_]*)['"]\s*\]/g;

function collectEnv() {
  const files = walkTs(root).filter((f) => {
    const r = rel(f);
    return !r.startsWith('tests/') && !r.startsWith('scripts/');
  });
  /** @type {Map<string, Set<string>>} */
  const byName = new Map();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const fileRel = rel(file);
    for (const re of [ENV_DOT_RE, ENV_BRACKET_RE]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        const name = m[1];
        if (!byName.has(name)) byName.set(name, new Set());
        byName.get(name).add(fileRel);
      }
    }
  }
  const variables = [...byName.entries()]
    .map(([name, filesSet]) => ({
      name,
      files: [...filesSet].sort(),
      fileCount: filesSet.size,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    generatedAt: null,
    generator: 'scripts/docsGenerateInventories.mjs',
    note: 'Names discovered via static scan of process.env in application sources (excludes tests/ and scripts/). Not a claim that every name is required at runtime.',
    count: variables.length,
    variables,
  };
}

function collectMigrations() {
  const dir = path.join(root, 'cloudflare/worker/migrations');
  if (!fs.existsSync(dir)) {
    return {
      generatedAt: null,
      generator: 'scripts/docsGenerateInventories.mjs',
      count: 0,
      migrations: [],
    };
  }
  const migrations = fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((name) => {
      const full = path.join(dir, name);
      const text = fs.readFileSync(full, 'utf8');
      return {
        file: `cloudflare/worker/migrations/${name}`,
        bytes: Buffer.byteLength(text, 'utf8'),
        lines: text.split(/\r?\n/).length,
      };
    });
  return {
    generatedAt: null,
    generator: 'scripts/docsGenerateInventories.mjs',
    count: migrations.length,
    migrations,
  };
}

function writeJson(name, data) {
  const stamped = { ...data, generatedAt: new Date().toISOString().slice(0, 19) + 'Z' };
  const target = path.join(outDir, name);
  fs.mkdirSync(outDir, { recursive: true });
  // Stable stringify: pretty, trailing newline
  fs.writeFileSync(target, JSON.stringify(stamped, null, 2) + '\n', 'utf8');
  return { file: rel(target), count: data.count };
}

const routes = collectRoutes();
const env = collectEnv();
const migrations = collectMigrations();

const written = [
  writeJson('generated-route-inventory.json', routes),
  writeJson('generated-env-inventory.json', env),
  writeJson('generated-migration-inventory.json', migrations),
];

console.log('docs:generate inventories');
for (const w of written) {
  console.log(`  ${w.file} (${w.count})`);
}
console.log('docs:generate OK');
