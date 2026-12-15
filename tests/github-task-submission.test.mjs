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

test('without a broker, commits the exact request bytes to the private repository and dispatches asset id 0', async () => {
  const { createHash } = await import('node:crypto');
  const HEAD = 'a'.repeat(40), TREE = 'b'.repeat(40), BLOB = 'c'.repeat(40), NEWTREE = 'd'.repeat(40), NEWCOMMIT = 'e'.repeat(40);
  const calls = [];
  let blobText = '';
  let conflicts = 1; // first ref update loses a race; the client must re-read the head and retry once
  const fetchImpl = async (url, init = {}) => {
    const u = String(url), method = init.method || 'GET';
    calls.push(method + ' ' + u.replace('https://api.github.com', ''));
    if (u.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: HEAD } }), { status: 200 });
    if (u.endsWith('/git/commits/' + HEAD)) return new Response(JSON.stringify({ tree: { sha: TREE } }), { status: 200 });
    if (u.endsWith('/git/blobs')) { blobText = Buffer.from(JSON.parse(init.body).content, 'base64').toString('utf8'); return new Response(JSON.stringify({ sha: BLOB }), { status: 201 }); }
    if (u.endsWith('/git/trees')) {
      const tree = JSON.parse(init.body).tree;
      assert.equal(tree[0].path, 'users/42/requests/task_git_1.json');
      return new Response(JSON.stringify({ sha: NEWTREE }), { status: 201 });
    }
    if (u.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: NEWCOMMIT }), { status: 201 });
    if (u.endsWith('/git/refs/heads/main')) return conflicts-- > 0 ? new Response('{}', { status: 422 }) : new Response('{}', { status: 200 });
    if (u.includes('/actions/workflows/mosaic-task-worker.yml/dispatches')) return new Response(null, { status: 204 });
    throw new Error('Unexpected network request ' + u);
  };
  const client = createGitHubTaskSubmissionClient({ token: 'github_pat_x', ownerGitHubId: '42', fetchImpl });
  const result = await client.submit({ taskType: 'chat.respond', payload: { text: 'private prompt' }, taskId: 'task_git_1', idempotencyKey: 'stable-idempotency-123456' });
  assert.equal(result.requestAssetId, 0);
  assert.equal(result.requestSha256, 'sha256:' + createHash('sha256').update(blobText).digest('hex'), 'checksum must match the committed bytes');
  assert.equal(JSON.parse(blobText).payload.text, 'private prompt');
  assert.ok(calls.filter((c) => c.startsWith('PATCH ')).length === 2, 'one conflicted and one successful ref update');
  assert.ok(calls[calls.length - 1].startsWith('POST ') && calls[calls.length - 1].includes('/dispatches'));
});
