// Scheduled source collector; property extraction runs in its own 10-minute workflow.
import { runArchiveCollectionCycle } from '../server/immogr/archive-collector.ts';

const result = await runArchiveCollectionCycle();
console.log('[ImmoGRArchiveCollector]', JSON.stringify(result));
if (result.status === 'blocked' || result.status === 'rate_limited' || result.status === 'skipped' || result.status === 'error') {
  throw new Error('ImmoGR source collection did not run: ' + JSON.stringify(result));
}
