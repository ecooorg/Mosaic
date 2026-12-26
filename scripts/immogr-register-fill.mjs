#!/usr/bin/env node
// Adds to the registry cards what the downloaded building register knows about their address (D-IMMOGR-079).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fillRegistryFromRegister } from '../src/immogr/registerFill.ts';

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
