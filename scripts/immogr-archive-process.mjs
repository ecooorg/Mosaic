// Reprocess all 45 localities after archive captures; parser v25; second-pass reviewed enrichment enabled; rebase on remote main; export confirmation labels also normalizes tariff/area evidence and title-variant deduplication.
import { runArchivePropertyProcessingCycle } from '../server/immogr/archive-collector.ts';

const result = await runArchivePropertyProcessingCycle();
console.log('[ImmoGRScheduledProcessor]', JSON.stringify(result));
if (result.status === 'blocked' || result.status === 'error' || result.status === 'rate_limited') {
  throw new Error('ImmoGR property processing did not complete: ' + JSON.stringify(result));
}
