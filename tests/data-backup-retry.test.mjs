import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWithRetry } from '../scripts/data-backup-lib.mjs';

test('a dropped connection or a 5xx answer is retried until it succeeds', async () => {
  const answers = [new TypeError('fetch failed'), { status: 503 }, { status: 200 }];
  let calls = 0;
  const fetchImpl = async () => { const next = answers[calls++]; if (next instanceof Error) throw next; return next; };
  assert.equal((await fetchWithRetry('https://example.test', {}, { delayMs: 0, fetchImpl })).status, 200);
  assert.equal(calls, 3);
});

test('retries are bounded and a client error is not retried', async () => {
  let calls = 0;
  await assert.rejects(fetchWithRetry('https://example.test', {}, { attempts: 3, delayMs: 0, fetchImpl: async () => { calls += 1; throw new TypeError('fetch failed'); } }), /fetch failed/);
  assert.equal(calls, 3);
  calls = 0;
  assert.equal((await fetchWithRetry('https://example.test', {}, { delayMs: 0, fetchImpl: async () => { calls += 1; return { status: 403 }; } })).status, 403);
  assert.equal(calls, 1);
});
