// Moves the candidates that meet D-IMMOGR-063/093 into the private registry and applies the session's decisions. Runs on a checkout of Mosaic-data in ./data,
// before the registry rebuild. Prints counts only: record contents stay private.
import { readFile, writeFile } from 'node:fs/promises';
import { collectCandidates } from '../src/immogr/candidates.ts';
import { promoteCandidates } from '../src/immogr/promotion.ts';

const API = process.env.IMMOGR_API || 'https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates';
const read = async (file) => (await readFile(file, 'utf8').catch(() => '')).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));

const candidates = await collectCandidates(async (offset) => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(API + '?view=rows&offset=' + offset, { headers: { 'X-Mosaic-Guest': '1', Origin: 'https://ecooorg.github.io' }, signal: AbortSignal.timeout(60000) });
    if (response.ok) return response.json();
    if (attempt >= 3) throw new Error('Candidates could not be read: HTTP ' + response.status);
    await new Promise((done) => setTimeout(done, 3000));
  }
});

const file = 'data/immogr/registry/properties.jsonl';
const registry = await read(file);
if (!registry.length) throw new Error('The registry is empty or unreadable; nothing is written.');
const removed = (await read('data/immogr/registry/excluded-properties.jsonl')).filter((row) => row.exclusion?.removedByOwner);
const decisions = await read('data/immogr/registry/candidate-decisions.jsonl');
const result = promoteCandidates(candidates, registry, removed, decisions);
if (result.added || result.filled) await writeFile(file, result.rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
console.log('[ImmoGRPromotion] candidates ' + candidates.length + ', added ' + result.added + ', filled ' + result.filled + ', possible duplicates ' + result.held);
