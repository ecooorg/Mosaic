import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ENTRY_MAX_BYTES = 500 * 1024;
const ENTRY_MAX_GZIP_BYTES = 160 * 1024;
const assetsDir = resolve('dist/assets');
const entryFiles = readdirSync(assetsDir).filter((name) => /^index-[A-Za-z0-9_-]+\\.js$/.test(name));

if (entryFiles.length !== 1) {
  throw new Error(`Expected exactly one main JS entry chunk in ${assetsDir}; found ${entryFiles.length}.`);
}

const entryName = entryFiles[0];
const entryPath = join(assetsDir, entryName);
const bytes = readFileSync(entryPath);
const rawBytes = bytes.byteLength;
const gzipBytes = gzipSync(bytes).byteLength;
const format = (size) => `${(size / 1024).toFixed(1)} KiB`;

console.log(`[bundle-budget] ${entryName}: ${format(rawBytes)} raw, ${format(gzipBytes)} gzip (limits: ${format(ENTRY_MAX_BYTES)} / ${format(ENTRY_MAX_GZIP_BYTES)}).`);

if (rawBytes > ENTRY_MAX_BYTES || gzipBytes > ENTRY_MAX_GZIP_BYTES) {
  throw new Error('Main JavaScript entry chunk exceeded its production size budget. Split or lazy-load the responsible feature before increasing the limit.');
}
