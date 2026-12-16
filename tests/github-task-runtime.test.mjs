import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGitHubTaskRuntimeClient } from '../src/platform/githubTaskRuntime.ts';

test('reads private task metadata and verifies result asset checksum before parsing', async () => {
  const resultBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, taskId: 'task_result_1', taskType: 'chat.respond', createdAt: '2026-12-15T14:00:00.000Z', output: 'private result' }));
  const digest = 'sha256:' + createHash('sha256').update(resultBytes).digest('hex');
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/contents/users/42/tasks/task_result_1.json')) {
      const value = { schemaVersion: 1, taskId: 'task_result_1', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 654, resultSha256: digest };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/654')) {
      assert.equal(init.headers.Accept, 'application/octet-stream');
      return new Response(resultBytes, { status: 200 });
    }
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  const state = await client.getTask('task_result_1');
  assert.equal(state.status, 'succeeded');
  const result = await client.getResult('task_result_1');
  assert.equal(result.output, 'private result');
  assert.equal(calls.length, 4, 'state read twice, the committed result attempt, then the Release asset fallback');
});


test('reassembles large private results from bounded GitHub Contents chunks and verifies the full digest', async () => {
  const chunkSize = 700 * 1024;
  // Keep a valid JSON payload while exercising the same multi-chunk transport using a large padding field.
  const resultObject = { schemaVersion: 1, taskId: 'task_big_1', taskType: 'api.proxy', createdAt: '2026-12-16T06:00:00.000Z', output: 'large', padding: 'x'.repeat(5 * 1024 * 1024) };
  const resultBytes = Buffer.from(JSON.stringify(resultObject));
  const resultDigest = 'sha256:' + createHash('sha256').update(resultBytes).digest('hex');
  const resultChunks = [];
  for (let offset = 0; offset < resultBytes.length; offset += chunkSize) resultChunks.push(resultBytes.subarray(offset, Math.min(resultBytes.length, offset + chunkSize)));
  let activeChunks = 0, maxActiveChunks = 0;
  const fetchImpl = async (url, init = {}) => {
    const value = String(url);
    if (value.includes('/contents/users/42/tasks/task_big_1.json')) {
      const state = { status: 'succeeded', resultAssetId: 999, resultSha256: resultDigest, resultChunkCount: resultChunks.length, resultBytes: resultBytes.length };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(state)).toString('base64') }), { status: 200 });
    }
    const match = value.match(/results\/task_big_1\/(\d{4})\.part/);
    if (match) {
      assert.equal(init.headers.Accept, 'application/vnd.github.raw');
      activeChunks++; maxActiveChunks = Math.max(maxActiveChunks, activeChunks);
      await new Promise((resolve) => setTimeout(resolve, 5));
      activeChunks--;
      return new Response(resultChunks[Number(match[1])], { status: 200 });
    }
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'tok', ownerGitHubId: '42', fetchImpl });
  const result = await client.getResult('task_big_1');
  assert.equal(result.output, 'large');
  assert.equal(result.padding.length, 5 * 1024 * 1024);
  assert.ok(resultChunks.length > 1);
  assert.ok(maxActiveChunks > 1, 'result chunks should be downloaded concurrently');
});

test('rejects a result asset whose digest differs from task metadata', async () => {
  const bytes = Buffer.from('tampered');
  const fetchImpl = async (url) => {
    if (String(url).includes('/contents/users/42/tasks/task_result_2.json')) {
      const value = { schemaVersion: 1, taskId: 'task_result_2', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 655, resultSha256: 'sha256:' + '0'.repeat(64) };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/655')) return new Response(bytes, { status: 200 });
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  await assert.rejects(() => client.getResult('task_result_2'), /integrity check failed/);
});

test('returns structured ImmoGR archive results only after checksum verification', async () => {
  const resultBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, taskId: 'task_immogr_1', taskType: 'immogr.locality-search', createdAt: '2026-12-15T14:00:00.000Z', output: 'ImmoGR archive search', externalSearchProvidersInvoked: false, data: { cards: [{ id: 'p1', title: 'Haus Test' }] } }));
  const digest = 'sha256:' + createHash('sha256').update(resultBytes).digest('hex');
  const fetchImpl = async (url) => {
    if (String(url).includes('/contents/users/42/tasks/task_immogr_1.json')) {
      const value = { schemaVersion: 1, taskId: 'task_immogr_1', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 777, resultSha256: digest };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/777')) return new Response(resultBytes, { status: 200 });
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  const result = await client.getResult('task_immogr_1');
  assert.equal(result.taskType, 'immogr.locality-search');
  assert.equal(result.externalSearchProvidersInvoked, false);
  assert.equal(result.data.cards[0].id, 'p1');
});

test('P133.88 API adapter serves session routes locally and proxies allowed calls through one api.proxy task', async () => {
  const { createGitHubApiAdapter } = await import('../src/platform/githubApiAdapter.ts');
  const submitted = [];
  const fakeRuntime = {
    submit: async (input) => { submitted.push(input); return { taskId: 'task1', accepted: true }; },
    getTask: async () => ({ status: 'succeeded' }),
    getResult: async () => ({ data: { status: 200, body: { success: true, reply: 'hi' }, retryAfter: null, requestId: 'r1' } }),
  };
  const realCalls = [];
  const fetchImpl = async (url) => {
    realCalls.push(String(url));
    if (String(url).endsWith('/user')) return new Response(JSON.stringify({ id: 42, login: 'owner' }), { status: 200 });
    if (String(url).endsWith('/repos/ecooorg/Mosaic-data')) return new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 });
    throw new Error('unexpected ' + url);
  };
  const adapter = createGitHubApiAdapter({ fetchImpl, pollMs: 1, createRuntime: () => fakeRuntime });
  const call = (path, init) => adapter.handle(new URL(path, 'https://x.test'), init);
  assert.deepEqual(await (await call('/api/session')).json(), { success: true, authenticated: false, required: true, projectModeEnabled: false });
  assert.equal((await call('/api/agent/expert', { method: 'POST', body: '{}' })).status, 401);
  const bad = await call('/api/login', { method: 'POST', body: JSON.stringify({ password: 'ghp_classic' }) });
  assert.equal(bad.status, 401);
  const ok = await call('/api/login', { method: 'POST', body: JSON.stringify({ password: 'github_pat_' + 'a'.repeat(30) }) });
  assert.equal(ok.status, 200);
  assert.equal((await (await call('/api/session')).json()).authenticated, true);
  const res = await call('/api/agent/expert', { method: 'POST', body: JSON.stringify({ brief: { decision: 'x' } }) });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).reply, 'hi');
  assert.equal(res.headers.get('x-request-id'), 'r1');
  assert.deepEqual(submitted[0], { taskType: 'api.proxy', payload: { method: 'POST', route: '/api/agent/expert', bodyJson: JSON.stringify({ brief: { decision: 'x' } }) } });
  const unavailable = await call('/api/projects', { method: 'POST', body: '{}' });
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).code, 'GITHUB_ONLY_UNAVAILABLE');
  assert.equal(submitted.length, 1, 'unavailable routes never create tasks');
  await call('/api/logout', { method: 'POST' });
  assert.equal((await (await call('/api/session')).json()).authenticated, false);
});

test('P133.90 token vault: encrypted at rest, unlocks with the password, forgets expired tokens', async () => {
  const { createGitHubApiAdapter, hasSavedToken } = await import('../src/platform/githubApiAdapter.ts');
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => { memory.set(k, v); }, removeItem: (k) => { memory.delete(k); } };
  const pat = 'github_pat_' + 'b'.repeat(30);
  let rejected = false;
  const fetchImpl = async (url) => {
    if (rejected) return new Response('{}', { status: 401 });
    if (String(url).endsWith('/user')) return new Response(JSON.stringify({ id: 7, login: 'o' }), { status: 200 });
    return new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 });
  };
  const make = () => createGitHubApiAdapter({ fetchImpl, storage, createRuntime: () => ({}) });
  const login = (adapter, body) => adapter.handle(new URL('/api/login', 'https://x.test'), { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await login(make(), { password: pat, remember: 'short' })).status, 400);
  assert.equal(hasSavedToken(storage), false);
  assert.equal((await login(make(), { password: pat, remember: 'a long password 1' })).status, 200);
  assert.equal(hasSavedToken(storage), true);
  assert.ok(!memory.get('mosaic_token_vault_v1').includes(pat), 'the token is never stored in clear text');
  assert.equal((await login(make(), { password: 'wrong password!' })).status, 401);
  assert.equal(hasSavedToken(storage), true, 'a wrong password keeps the vault');
  assert.equal((await login(make(), { password: 'a long password 1' })).status, 200, 'a new session unlocks with the password');
  rejected = true;
  const expired = await login(make(), { password: 'a long password 1' });
  assert.equal(expired.status, 401);
  assert.equal((await expired.json()).code, 'VAULT_TOKEN_EXPIRED');
  assert.equal(hasSavedToken(storage), false, 'an expired token is removed');
});

test('P133.91 a new page load restores the tab session, and the diagnostics route returns the request log', async () => {
  const { createGitHubApiAdapter } = await import('../src/platform/githubApiAdapter.ts');
  const mk = () => { const m = new Map(); return { m, s: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } } }; };
  const tab = mk(); const local = mk();
  const pat = 'github_pat_' + 'c'.repeat(30);
  const fetchImpl = async (url) => String(url).endsWith('/user')
    ? new Response(JSON.stringify({ id: 9, login: 'o' }), { status: 200 })
    : new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 });
  const runtime = { submit: async () => ({ taskId: 't9', accepted: true }), getTask: async () => ({ status: 'succeeded' }),
    getResult: async () => ({ data: { status: 200, body: { success: true }, logs: ['server line'] } }) };
  const make = () => createGitHubApiAdapter({ fetchImpl, storage: local.s, tabStorage: tab.s, pollMs: 1, createRuntime: () => runtime });
  const call = (a, path, init) => a.handle(new URL(path, 'https://x.test'), init);
  const first = make();
  assert.equal((await call(first, '/api/login', { method: 'POST', body: JSON.stringify({ password: pat }) })).status, 200);
  const reloaded = make();
  assert.equal((await (await call(reloaded, '/api/session')).json()).authenticated, true, 'session survives a page load in the same tab');
  assert.equal((await call(make(), '/api/immogr/archive/status', { method: 'GET' })).status, 200, 'ImmoGR page requests are signed in after navigation');
  const logs = await call(make(), '/api/diagnostics/all-logs', { method: 'GET' });
  assert.equal(logs.status, 200);
  assert.match(logs.headers.get('content-disposition'), /mosaic-logs-.*\.json/);
  const body = await logs.json();
  assert.equal(body.entries.at(-1).route, '/api/immogr/archive/status');
  assert.deepEqual(body.entries.at(-1).workerLogs, ['server line']);
  await call(reloaded, '/api/logout', { method: 'POST' });
  assert.equal((await (await call(make(), '/api/session')).json()).authenticated, false);
});

test('P133.92 reads the result committed next to the task state when Release assets cannot be downloaded', async () => {
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, taskId: 'task_git_1', taskType: 'api.proxy', createdAt: '2026-12-15T20:00:00.000Z', output: '', data: { status: 200, body: { success: true } } }));
  const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).includes('/contents/users/42/tasks/task_git_1.json')) {
      const state = { status: 'succeeded', resultAssetId: 77, resultSha256: digest };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(state)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/contents/users/42/results/task_git_1.json')) {
      assert.match(init.headers.Accept, /raw/);
      return new Response(bytes, { status: 200 });
    }
    throw new TypeError('Failed to fetch');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'tok', ownerGitHubId: '42', fetchImpl });
  const result = await client.getResult('task_git_1');
  assert.equal(result.data.status, 200);
  assert.ok(!calls.some((u) => u.includes('/releases/assets/')), 'no Release asset download is attempted when the committed result verifies');
});


test('P133.93 reports a completed task result-download failure distinctly from worker unavailability', async () => {
  const { createGitHubApiAdapter } = await import('../src/platform/githubApiAdapter.ts');
  const fetchImpl = async (url) => String(url).endsWith('/user')
    ? new Response(JSON.stringify({ id: 42, login: 'owner' }), { status: 200 })
    : new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 });
  const runtime = { submit: async () => ({ taskId: 'task-result-error', accepted: true }), getTask: async () => ({ status: 'succeeded' }), getResult: async () => { throw new Error('chunk download failed'); } };
  const adapter = createGitHubApiAdapter({ fetchImpl, pollMs: 1, createRuntime: () => runtime });
  const call = (path, init) => adapter.handle(new URL(path, 'https://x.test'), init);
  await call('/api/login', { method: 'POST', body: JSON.stringify({ password: 'github_pat_' + 'z'.repeat(30) }) });
  const response = await call('/api/agent/expert', { method: 'POST', body: '{}' });
  assert.equal(response.status, 502);
  assert.equal((await response.json()).code, 'GITHUB_RESULT_UNAVAILABLE');
});

test('P133.93 stops polling after repeated task-state read failures', async () => {
  const { createGitHubApiAdapter } = await import('../src/platform/githubApiAdapter.ts');
  const fetchImpl = async (url) => String(url).endsWith('/user')
    ? new Response(JSON.stringify({ id: 42, login: 'owner' }), { status: 200 })
    : new Response(JSON.stringify({ id: 1497525425, private: true, permissions: { push: true } }), { status: 200 });
  let reads = 0;
  const runtime = { submit: async () => ({ taskId: 'task-state-error', accepted: true }), getTask: async () => { reads++; throw new Error('status read failed'); }, getResult: async () => null };
  const adapter = createGitHubApiAdapter({ fetchImpl, pollMs: 1, createRuntime: () => runtime });
  const call = (path, init) => adapter.handle(new URL(path, 'https://x.test'), init);
  await call('/api/login', { method: 'POST', body: JSON.stringify({ password: 'github_pat_' + 'y'.repeat(30) }) });
  const response = await call('/api/agent/expert', { method: 'POST', body: '{}' });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'GITHUB_TASK_STATUS_UNAVAILABLE');
  assert.equal(reads, 3);
});
