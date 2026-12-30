// Lists the candidates that wait for a session's decision (D-IMMOGR-093). Reads a checkout of Mosaic-data given as the
// first argument. Prints private records: run it only in a private session, never in a workflow.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { collectCandidates } from '../src/immogr/candidates.ts';
import { matchRegistry, registryIndex, waitingReason } from '../src/immogr/promotion.ts';

const API = process.env.IMMOGR_API || 'https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates';
const root = process.argv[2];
if (!root) throw new Error('Usage: node --import tsx scripts/immogr-waiting.mjs <path to Mosaic-data>');
const read = async (name) => (await readFile(path.join(root, 'data/immogr/registry', name), 'utf8').catch(() => '')).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));

const registry = await read('properties.jsonl');
if (!registry.length) throw new Error('The registry is empty or unreadable.');
const index = registryIndex(registry), gone = registryIndex((await read('excluded-properties.jsonl')).filter((row) => row.exclusion?.removedByOwner));
const decided = new Set((await read('candidate-decisions.jsonl')).map((item) => String(item.candidateId)));
const candidates = await collectCandidates(async (offset) => {
  const response = await fetch(API + '?view=rows&offset=' + offset, { headers: { 'X-Mosaic-Guest': '1', Origin: 'https://ecooorg.github.io' }, signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('Candidates could not be read: HTTP ' + response.status);
  return response.json();
});

const byId = new Map(registry.map((row) => [String(row.propertyId), row]));
let count = 0;
for (const card of candidates) {
  if ([card.id, ...(card.records || []).map((item) => item.id)].some((id) => decided.has(String(id))) || matchRegistry(card, gone).same) continue;
  const match = matchRegistry(card, index), reason = waitingReason(card, match);
  if (!reason) continue;
  count += 1;
  const brief = (row) => ({ id: row.propertyId || row.id, address: row.address, rooms: row.rooms, areaSqm: row.areaSqm, priceText: row.priceText, status: row.registryStatus || row.listingType, urls: [row.url, ...(row.evidence || []).map((item) => item?.url)].filter(Boolean).slice(0, 4) });
  const street = String(card.address || '').split(',')[0].toLowerCase().replace(/str(?:\.|asse)/, 'str');
  const alike = [...byId.values()].filter((row) => street.length > 4 && String(row.address || '').toLowerCase().replace(/str(?:\.|asse)/, 'str').startsWith(street) && Number(row.rooms) === Number(card.rooms));
  console.log(JSON.stringify({ reason, candidate: { ...brief(card), title: card.title, localityId: card.localityId, description: String(card.description || '').slice(0, 300) }, alike: alike.slice(0, 4).map(brief) }));
}
console.error('[ImmoGRWaiting] ' + count);
