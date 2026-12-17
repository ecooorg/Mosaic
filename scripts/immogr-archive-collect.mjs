// Scheduled source collector; property extraction runs in its own 10-minute workflow.
import { runArchiveCollectionCycle } from '../server/immogr/archive-collector.ts';

const result = await runArchiveCollectionCycle();
const safeSummary = (value) => Object.fromEntries(Object.entries(value || {}).flatMap(([key, item]) => {
  if (typeof item === 'number' || typeof item === 'boolean' || (typeof item === 'string' && ['status', 'runId'].includes(key))) return [[key, item]];
  if (Array.isArray(item)) return [[key + 'Count', item.length]];
  return [];
}));

console.log('[ImmoGRArchiveCollector]', JSON.stringify(process.env.GITHUB_ACTIONS === 'true' ? safeSummary(result) : result));
if (result.status === 'blocked' || result.status === 'rate_limited' || result.status === 'skipped' || result.status === 'error') {
  throw new Error(process.env.GITHUB_ACTIONS === 'true' ? 'Private ImmoGR source collection did not run; details withheld.' : 'ImmoGR source collection did not run: ' + JSON.stringify(result));
}
