// Reprocess all 45 localities after archive captures; parser v25; second-pass reviewed enrichment enabled; rebase on remote main; export confirmation labels also normalizes tariff/area evidence and title-variant deduplication.
import { runArchivePropertyProcessingCycle } from '../server/immogr/archive-collector.ts';

const result = await runArchivePropertyProcessingCycle();
const safeSummary = (value) => Object.fromEntries(Object.entries(value || {}).flatMap(([key, item]) => {
  if (typeof item === 'number' || typeof item === 'boolean' || (typeof item === 'string' && ['status', 'runId'].includes(key))) return [[key, item]];
  if (Array.isArray(item)) return [[key + 'Count', item.length]];
  return [];
}));

console.log('[ImmoGRScheduledProcessor]', JSON.stringify(process.env.GITHUB_ACTIONS === 'true' ? safeSummary(result) : result));
if (result.status === 'blocked' || result.status === 'error' || result.status === 'rate_limited') {
  throw new Error(process.env.GITHUB_ACTIONS === 'true' ? 'Private ImmoGR property processing did not complete; details withheld.' : 'ImmoGR property processing did not complete: ' + JSON.stringify(result));
}
