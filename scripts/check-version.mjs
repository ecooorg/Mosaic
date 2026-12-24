/**
 * Version gate. The ONLY version source is the root VERSION file, "MAJOR.MINOR.PATCH" (AGENTS.md, "Version numbering"):
 * MAJOR = development cycle, MINOR = product delivery, PATCH = non-product delivery.
 * package.json "version" is a mirror for npm, written by `npm run version:sync`. Documents are never compared.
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
  return /^\d+\.\d+\.\d+$/.test(String(text ?? '')) ? [] : [`VERSION must be MAJOR.MINOR.PATCH (e.g. "133.151.0"), got ${JSON.stringify(text)}`];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let version, pkg;
  try {
    version = fs.readFileSync(path.resolve(process.cwd(), 'VERSION'), 'utf8').trim();
    pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  } catch (e) { console.error(`version files unreadable: ${e.message}`); process.exit(1); }
  const errors = versionErrors(version);
  if (pkg.version !== version) errors.push(`package.json version ${pkg.version} differs from VERSION ${version}; run npm run version:sync`);
  if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
  console.log(`Version check OK: ${version}`);
}
