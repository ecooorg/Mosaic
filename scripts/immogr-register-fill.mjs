#!/usr/bin/env node
// Adds to the registry cards what the downloaded building register knows about their address (D-IMMOGR-079) and
// what the saved list pages of the locality archives say about them (D-IMMOGR-092).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fillRegistryFromRegister } from '../src/immogr/registerFill.ts';
import { fillRegistryFromArchive } from '../src/immogr/archiveFill.ts';

const registry = 'data/immogr/registry/properties.jsonl';
const snapshot = 'data/immogr/enrichment/official/gwr-units.jsonl.gz';
const lines = (text) => text.split('\n').filter(Boolean).map((line) => JSON.parse(line));

if (!existsSync(snapshot)) console.log('[ImmoGRRegisterFill] no register snapshot; nothing to add');
else {
  const rows = lines(readFileSync(registry, 'utf8'));
  const result = fillRegistryFromRegister(rows, lines(gunzipSync(readFileSync(snapshot)).toString('utf8')));
  if (result.changed) writeFileSync(registry, result.rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
  console.log('[ImmoGRRegisterFill]', JSON.stringify({ cards: rows.length, changed: result.changed }));
}

const archive = 'data/immogr/archive';
const documents = readdirSync(archive, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  .map((entry) => archive + '/' + entry.name + '/documents.jsonl').filter((file) => existsSync(file))
  .flatMap((file) => lines(readFileSync(file, 'utf8')));
const corrections = 'data/immogr/registry/corrections.jsonl';
// A value the check against the source cleared or replaced must not come back from an archive.
const held = new Set((existsSync(corrections) ? lines(readFileSync(corrections, 'utf8')) : [])
  .filter((item) => ['rooms', 'areaSqm', 'priceText', 'askingRentCHF'].some((field) => field in (item.set || {})))
  .map((item) => item.propertyId));
const found = fillRegistryFromArchive(lines(readFileSync(registry, 'utf8')), documents, held);
if (found.changed) writeFileSync(registry, found.rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
console.log('[ImmoGRArchiveFill]', JSON.stringify({ documents: documents.length, changed: found.changed }));
