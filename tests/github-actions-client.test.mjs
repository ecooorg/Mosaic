import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGitHubActionsClient,
  GitHubActionsApiError,
  MOSAIC_TASK_WORKFLOW,
  MOSAIC_TASK_REPOSITORY,
} from '../src/platform/githubActions.ts';

function response(body = null, status = 204) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('dispatch sends only opaque asset metadata to the fixed private task workflow', async () => {
  let call;
  const client = createGitHubActionsClient({
    token: 'ghu_memory_only',
    fetchImpl: async (url, init) => { call = { url: String(url), init }; return response(); },
  });
  const result = await client.dispatchTask({
    taskId: 'task_01',
    requestAssetId: 12345,
    requestSha256: 'sha256:' + 'a'.repeat(64),
    expectedRevision: 7,
  });
  assert.deepEqual(result, { accepted: true, taskId: 'task_01' });
  assert.equal(call.url, 'https://api.github.com/repos/' + MOSAIC_TASK_REPOSITORY + '/actions/workflows/' + MOSAIC_TASK_WORKFLOW + '/dispatches');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.headers.Authorization, 'Bearer ghu_memory_only');
  const body = JSON.parse(call.init.body);
  assert.equal(body.ref, 'main');
  assert.deepEqual(body.inputs, {
    task_id: 'task_01',
    request_asset_id: '12345',
    request_sha256: 'sha256:' + 'a'.repeat(64),
    expected_revision: '7',
  });
  assert.equal(JSON.stringify(body).includes('prompt'), false);
});

test('dispatch rejects prompt/content fields and malformed task metadata', async () => {
  const client = createGitHubActionsClient({ token: 'ghu_test', fetchImpl: async () => response() });
  await assert.rejects(() => client.dispatchTask({
    taskId: 'task_01', requestAssetId: 1, requestSha256: 'sha256:' + 'b'.repeat(64), expectedRevision: 0, prompt: 'secret content',
  }), /prompt\/content fields are forbidden/);
  await assert.rejects(() => client.dispatchTask({
    taskId: 'bad id', requestAssetId: 1, requestSha256: 'sha256:' + 'b'.repeat(64), expectedRevision: 0,
  }), /Invalid task ID/);
  await assert.rejects(() => client.dispatchTask({
    taskId: 'task_01', requestAssetId: -1, requestSha256: 'sha256:' + 'b'.repeat(64), expectedRevision: 0,
  }), /Invalid request asset ID/);
});

test('task run lookup filters by run-name and returns newest first', async () => {
  const client = createGitHubActionsClient({
    token: 'ghu_test',
    fetchImpl: async () => response({ workflow_runs: [
      { id: 1, run_number: 1, display_title: 'Mosaic task task_01', status: 'completed', conclusion: 'success', created_at: 'a', updated_at: 'b', html_url: 'url1' },
      { id: 2, run_number: 2, display_title: 'Mosaic task task_02', status: 'in_progress', conclusion: null, created_at: 'c', updated_at: 'd', html_url: 'url2' },
      { id: 3, run_number: 3, display_title: 'Mosaic task task_01', status: 'queued', conclusion: null, created_at: 'e', updated_at: 'f', html_url: 'url3' },
    ] }, 200),
  });
  const runs = await client.listTaskRuns('task_01');
  assert.deepEqual(runs.map((run) => run.id), [3, 1]);
  assert.equal(runs[0].status, 'queued');
});

test('run status and cancellation use numeric run IDs', async () => {
  const calls = [];
  const client = createGitHubActionsClient({
    token: 'ghu_test',
    fetchImpl: async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method || 'GET' });
      if (String(url).endsWith('/cancel')) return response(null, 202);
      return response({ id: 99, run_number: 4, status: 'in_progress', conclusion: null, created_at: 'a', updated_at: 'b', html_url: 'url' }, 200);
    },
  });
  assert.equal((await client.getTaskRun(99)).status, 'in_progress');
  assert.deepEqual(await client.cancelTaskRun(99), { accepted: true, runId: 99 });
  assert.equal(calls[1].method, 'POST');
  await assert.rejects(() => client.getTaskRun(-1), /Invalid workflow run ID/);
});

test('GitHub Actions errors do not expose response bodies or tokens', async () => {
  const client = createGitHubActionsClient({
    token: 'ghu_secret_token',
    fetchImpl: async () => response({ message: 'ghu_secret_token internal details' }, 403),
  });
  await assert.rejects(() => client.listTaskRuns('task_01'), (error) => {
    assert.ok(error instanceof GitHubActionsApiError);
    assert.equal(error.status, 403);
    assert.equal(error.message.includes('ghu_secret_token'), false);
    return true;
  });
});
