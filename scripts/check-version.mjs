/**
 * Version gate. The root VERSION file is the only version source, SemVer 2.0.0 "MAJOR.MINOR.PATCH" (AGENTS.md,
 * "Version numbering"). package.json and package-lock.json must not carry a product version. This script only
 * validates; it never changes a version.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parsePatch(text) {
  // Also accepts patch identifiers such as "127.2" or "127.2a" (patch archive names).
  const m = /^(\d+)(?:\.\d+)*([a-z])?$/.exec(String(text ?? ''));
  if (!m) return null;
  const numeric = m[0].replace(/[a-z]$/i, '');
  return { text: m[0], major: m[1], parts: numeric.split('.').map(Number), letter: m[2] || null };
}

/** Negative / zero / positive like a comparator; missing trailing parts count as 0. */
export function comparePatch(a, b) {
  const n = Math.max(a.parts.length, b.parts.length);
  for (let i = 0; i < n; i++) { const d = (a.parts[i] ?? 0) - (b.parts[i] ?? 0); if (d) return d; }
  return 0;
}

export function versionErrors(text) {
  return /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(String(text ?? '')) ? [] : [`VERSION must be SemVer MAJOR.MINOR.PATCH (e.g. "1.4.0"), got ${JSON.stringify(text)}`];
}

/** Names of manifests that carry a competing product version. */
export function duplicateVersions({ pkg, lock }) {
  return [
    'version' in pkg && 'package.json',
    ('version' in lock || 'version' in (lock.packages?.[''] ?? {})) && 'package-lock.json',
  ].filter(Boolean);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const read = (name) => fs.readFileSync(path.resolve(process.cwd(), name), 'utf8');
  let version, manifests;
  try {
    version = read('VERSION').trim();
    manifests = { pkg: JSON.parse(read('package.json')), lock: JSON.parse(read('package-lock.json')) };
  } catch (e) { console.error(`version files unreadable: ${e.message}`); process.exit(1); }
  const errors = [...versionErrors(version), ...duplicateVersions(manifests).map((name) => `${name} must not define a product version; VERSION is the only source`)];
  if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
  console.log(`Version check OK: ${version}`);
}
