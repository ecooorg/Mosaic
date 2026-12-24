#!/usr/bin/env node
/** Copy the root VERSION into package.json and package-lock.json (mirrors for npm). VERSION is the only source. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { versionErrors } from './check-version.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const rootFlag = args.indexOf('--root');
if (args.some((arg, i) => !['--write', '--root'].includes(arg) && i !== rootFlag + 1) ||
    (rootFlag >= 0 && !args[rootFlag + 1])) {
  console.error('Usage: node scripts/version-metadata.mjs [--write] [--root DIRECTORY]');
  process.exit(2);
}
const root = resolve(rootFlag >= 0 ? args[rootFlag + 1] : '.');
const version = readFileSync(join(root, 'VERSION'), 'utf8').trim();
if (versionErrors(version).length) {
  console.error(`version: FAIL: ${versionErrors(version)[0]}`);
  process.exit(1);
}
const pkgPath = join(root, 'package.json');
const lockPath = join(root, 'package-lock.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
if (!lock.packages?.['']) {
  console.error('version: FAIL: package-lock.json has no root package metadata');
  process.exit(1);
}
if (pkg.name !== lock.name || pkg.name !== lock.packages[''].name) {
  console.error('version: FAIL: package names disagree; refusing automatic repair');
  process.exit(1);
}
const targets = [pkg, lock, lock.packages['']];
const mismatch = targets.some((target) => target.version !== version);
if (mismatch && !write) {
  console.error(`version: FAIL: package.json and package-lock.json must carry VERSION ${version}; run npm run version:sync`);
  process.exit(1);
}
if (mismatch) {
  for (const target of targets) target.version = version;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
}
console.log(`version: PASS (${version}${mismatch ? '; mirrors synchronized' : ''})`);
