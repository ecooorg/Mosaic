#!/usr/bin/env node
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const root = process.cwd();
const pendingPath = resolve(root, 'data/immogr/discovery/pending.json');
const registryPath = resolve(root, 'data/immogr/registry/properties.jsonl');
const pending = JSON.parse(readFileSync(pendingPath, 'utf8'));
if (pending.status !== 'PENDING') {
  console.log(JSON.stringify({ status: pending.status, integrated: 0, note: 'No pending discovery batch.' }));
  process.exit(0);
}
const batchPath = resolve(root, pending.batchFile);
const allowedRoot = resolve(root, 'data/immogr/discovery') + sep;
if (!batchPath.startsWith(allowedRoot)) throw new Error('Discovery batch path escapes the discovery directory.');
const parseJsonl = (text, label) => text.split(/\r?\n/).filter(Boolean).map((line, i) => {
  try { return JSON.parse(line); }
  catch (error) { throw new Error(label + ' invalid JSON line ' + (i + 1) + ': ' + error.message); }
});
const batch = parseJsonl(readFileSync(batchPath, 'utf8'), pending.batchFile);
if (!Number.isInteger(pending.expectedCount) || batch.length !== pending.expectedCount) {
  throw new Error('Expected ' + pending.expectedCount + ' discovery rows, got ' + batch.length);
}
const ids = batch.map(x => x.propertyId);
if (ids.some(x => !x) || new Set(ids).size !== ids.length) throw new Error('Discovery batch has missing or duplicate propertyId values.');
for (const p of batch) {
  if (!p.localityId || !p.displayName || !['apartment', 'house', 'chalet'].includes(p.unitType)) throw new Error('Invalid residential property identity: ' + p.propertyId);
  if (!Array.isArray(p.evidence) || p.evidence.length === 0) throw new Error('Property lacks source evidence: ' + p.propertyId);
  if (!Array.isArray(p.rentalEpisodes) || p.rentalEpisodes.length === 0) throw new Error('Property lacks rental-history evidence: ' + p.propertyId);
}
const properties = parseJsonl(readFileSync(registryPath, 'utf8'), 'canonical registry');
const beforeIds = properties.map(x => x.propertyId);
if (beforeIds.some(x => !x) || new Set(beforeIds).size !== beforeIds.length) throw new Error('Canonical registry already has missing/duplicate IDs.');
const existing = new Set(beforeIds);
const collisions = ids.filter(id => existing.has(id));
if (collisions.length) throw new Error('Discovery IDs already exist in canonical registry: ' + collisions.join(', '));
const overlap = batch.map(p => ({
  propertyId: p.propertyId,
  localityId: p.localityId,
  address: p.address || null,
  sameAddressExistingIds: properties.filter(x => x.localityId === p.localityId && p.address && x.address &&
    String(x.address).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() ===
    String(p.address).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()).map(x => x.propertyId)
}));
const next = [...properties, ...batch];
const afterIds = next.map(x => x.propertyId);
if (afterIds.length !== beforeIds.length + batch.length ||
    beforeIds.some(id => !afterIds.includes(id)) ||
    new Set(afterIds).size !== afterIds.length) {
  throw new Error('Refusing registry write: pre-existing propertyId set was not preserved.');
}
const registryText = next.map(x => JSON.stringify(x)).join('\n') + '\n';
parseJsonl(registryText, 'new canonical registry');
const atomic = (path, content) => {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + '.tmp';
  writeFileSync(temp, content, 'utf8');
  renameSync(temp, path);
};
atomic(registryPath, registryText);
pending.status = 'APPLIED';
pending.integratedAt = new Date().toISOString();
pending.integratedCount = batch.length;
pending.propertyCountBefore = properties.length;
pending.propertyCountAfter = next.length;
pending.propertyIdSetPreserved = true;
pending.sameAddressReview = overlap;
atomic(pendingPath, JSON.stringify(pending, null, 2) + '\n');
console.log(JSON.stringify({
  status: pending.status,
  integrated: batch.length,
  localityCountsAdded: batch.reduce((acc, p) => (acc[p.localityId] = (acc[p.localityId] || 0) + 1, acc), {}),
  propertyCountBefore: properties.length,
  propertyCountAfter: next.length,
  propertyIdSetPreserved: true,
  sameAddressReview: overlap
}, null, 2));
