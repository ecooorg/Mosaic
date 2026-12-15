import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubTaskSubmissionClient } from '../src/platform/githubTaskSubmission.ts';

test('uploads private request bytes through broker and dispatches opaque metadata only', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === 'https://broker.example/task-request') {
      const bytes = Buffer.from(init.body);
      const request = JSON.parse(bytes.toString('utf8'));
      return new Response(JSON.stringify({
        success: true,
        taskId: request.taskId,
        requestAssetId: 987,
        requestSha256: 'sha256:' + (await import('node:crypto')).createHash('sha256').update(bytes).digest('hex'),
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (String(url).includes('/actions/workflows/mosaic-task-worker.yml/dispatches')) return new Response(null, { status: 204 });
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskSubmissionClient({
    token: 'ghu_short_lived',
    brokerUrl: 'https://broker.example/auth',
    ownerGitHubId: '42',
    fetchImpl,
  });
  const result = await client.submit({
    taskType: 'chat.respond',
    payload: { text: 'private prompt', searchQuery: 'Mosaic' },
    taskId: 'task_submit_1',
    idempotencyKey: 'stable-idempotency-123456',
  });
  assert.equal(result.accepted, true);
  assert.equal(result.requestAssetId, 987);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://broker.example/task-request');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ghu_short_lived');
  const dispatch = JSON.parse(calls[1].init.body);
  assert.deepEqual(Object.keys(dispatch.inputs).sort(), ['expected_revision','request_asset_id','request_sha256','task_id']);
  assert.equal(JSON.stringify(dispatch).includes('private prompt'), false);
});

test('rejects an invalid broker receipt and never dispatches', async () => {
  let dispatches = 0;
  const client = createGitHubTaskSubmissionClient({
    token: 'ghu_short_lived',
    brokerUrl: 'https://broker.example',
    ownerGitHubId: '42',
    fetchImpl: async (url) => {
      if (String(url).endsWith('/task-request')) return new Response(JSON.stringify({ success: true, taskId: 'wrong', requestAssetId: 1, requestSha256: 'sha256:' + '0'.repeat(64) }), { status: 200 });
      dispatches++;
      return new Response(null, { status: 204 });
    },
  });
  await assert.rejects(() => client.submit({ taskType: 'chat.respond', payload: { text: 'x' } }));
  assert.equal(dispatches, 0);
});
