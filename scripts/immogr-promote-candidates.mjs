// Moves the candidates that meet D-IMMOGR-063 into the private registry. Runs on a checkout of Mosaic-data in ./data,
// before the registry rebuild. Prints counts only: record contents stay private.
import { readFile, writeFile } from 'node:fs/promises';
import { promoteCandidates } from '../src/immogr/promotion.ts';

const API = process.env.IMMOGR_API || 'https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates';
const read = async (file) => (await readFile(file, 'utf8').catch(() => '')).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));

const response = await fetch(API, { headers: { 'X-Mosaic-Guest': '1', Origin: 'https://ecooorg.github.io' }, signal: AbortSignal.timeout(60000) });
const payload = await response.json();
if (!response.ok || !payload.success || !Array.isArray(payload.candidates)) throw new Error('Candidates could not be read: HTTP ' + response.status);

const file = 'data/immogr/registry/properties.jsonl';
const registry = await read(file);
if (!registry.length) throw new Error('The registry is empty or unreadable; nothing is written.');
const removed = (await read('data/immogr/registry/excluded-properties.jsonl')).filter((row) => row.exclusion?.removedByOwner);
const result = promoteCandidates(payload.candidates, registry, removed);
if (result.added || result.filled) await writeFile(file, result.rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
console.log('[ImmoGRPromotion] candidates ' + payload.candidates.length + ', added ' + result.added + ', filled ' + result.filled + ', possible duplicates ' + result.held);
