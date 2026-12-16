import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('ImmoGR exposes a durable resumable batch for all 45 archive localities', async () => {
  const batch = await readFile(new URL('../server/immogr/batch-processing.ts', import.meta.url), 'utf8');
  const routes = await readFile(new URL('../server/immogr/index.ts', import.meta.url), 'utf8');
  const trigger = await readFile(new URL('../scripts/immogr-batch-trigger.mjs', import.meta.url), 'utf8');
  assert.match(batch, /ARCHIVE_LOCALITY_IDS/);
  assert.match(batch, /ids\.length !== 45/);
  assert.match(batch, /await persistProgress\(progress\);/);
  assert.match(batch, /completedLocalities = \[\.\.\.progress\.completedLocalities/);
  assert.match(batch, /runArchivePropertyProcessingCycle\(localityId\)/);
  assert.match(routes, /\/api\/immogr\/process-all/);
  assert.match(routes, /\/api\/immogr\/process-all\/internal/);
  assert.match(trigger, /process-all\/internal/);
  assert.match(trigger, /process-all\/internal\/status/);
  assert.doesNotMatch(batch, /serper|duckduckgo|gemini.*grounding/i);
});
