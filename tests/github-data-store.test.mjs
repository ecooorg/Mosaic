import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubDataStore, GitHubDataConflictError, MOSAIC_DATA_REPOSITORY } from '../src/platform/githubData.ts';

const sha = (n) => String(n).repeat(40);
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('private data store reads UTF-8 JSON only inside the authenticated user namespace', async () => {
  const calls = [];
  const store = createGitHubDataStore({
    token: 'ghu-test-token', ownerGitHubId: '12345',
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      const content = btoa(unescape(encodeURIComponent(JSON.stringify({ title: 'Grüezi', revision: 2 }))));
      return jsonResponse({ type: 'file', encoding: 'base64', content });
    },
  });
  const value = await store.readJson('users/12345/workspaces/ws_1/project.json');
  assert.deepEqual(value, { title: 'Grüezi', revision: 2 });
  assert.match(calls[0].url, new RegExp(MOSAIC_DATA_REPOSITORY.replace('/', '\\/')));
  assert.match(calls[0].url, /users\/12345\/workspaces\/ws_1\/project\.json/);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ghu-test-token');
});

test('path traversal and cross-user paths are rejected before network access', async () => {
  let calls = 0;
  const store = createGitHubDataStore({ token: 'token', ownerGitHubId: '12345', fetchImpl: async () => { calls++; return jsonResponse({}); } });
  await assert.rejects(() => store.readJson('users/99999/profile.json'), /outside the authenticated user namespace/);
  await assert.rejects(() => store.readJson('users/12345/../99999/profile.json'), /Invalid private record path/);
  await assert.rejects(() => store.readJson('users/12345/tasks/task.jsonl'), /Only approved JSON record paths/);
  assert.equal(calls, 0);
});

test('credential-like record fields are rejected before network access', async () => {
  let calls = 0;
  const store = createGitHubDataStore({ token: 'token', ownerGitHubId: '12345', fetchImpl: async () => { calls++; return jsonResponse({}); } });
  await assert.rejects(() => store.commitJsonBatch({
    expectedHeadSha: sha('a'), message: 'unsafe test',
    writes: [{ path: 'users/12345/profile.json', value: { profile: { apiKey: 'secret-value' } } }],
  }), /Credential-like fields are forbidden/);
  assert.equal(calls, 0);
});

test('batch commit uses expected head and non-force ref update', async () => {
  const calls = [];
  const store = createGitHubDataStore({
    token: 'token', ownerGitHubId: '12345',
    fetchImpl: async (url, init = {}) => {
      const u = String(url);
      calls.push({ url: u, init });
      if (u.endsWith('/git/ref/heads/main')) return jsonResponse({ object: { sha: sha('a') } });
      if (u.endsWith('/git/commits/' + sha('a'))) return jsonResponse({ tree: { sha: sha('b') } });
      if (u.endsWith('/git/blobs')) return jsonResponse({ sha: sha('c') });
      if (u.endsWith('/git/trees')) return jsonResponse({ sha: sha('d') });
      if (u.endsWith('/git/commits')) return jsonResponse({ sha: sha('e') });
      if (u.endsWith('/git/refs/heads/main')) return jsonResponse({ ref: 'refs/heads/main' });
      throw new Error('Unexpected URL: ' + u);
    },
  });
  const result = await store.commitJsonBatch({
    expectedHeadSha: sha('a'), message: 'save workspace',
    writes: [{ path: 'users/12345/workspaces/ws_1/project.json', value: { schemaVersion: 1, revision: 1 } }],
  });
  assert.equal(result.commitSha, sha('e'));
  assert.equal(result.parentSha, sha('a'));
  const refUpdate = calls.find((call) => call.init.method === 'PATCH');
  assert.ok(refUpdate);
  assert.deepEqual(JSON.parse(refUpdate.init.body), { sha: sha('e'), force: false });
  assert.equal(calls.filter((call) => call.init.method === 'POST').length, 3);
});

test('stale expected head fails before creating blobs', async () => {
  let postCount = 0;
  const store = createGitHubDataStore({
    token: 'token', ownerGitHubId: '12345',
    fetchImpl: async (url, init = {}) => {
      if (String(url).endsWith('/git/ref/heads/main')) return jsonResponse({ object: { sha: sha('b') } });
      if (String(url).endsWith('/git/commits/' + sha('b'))) return jsonResponse({ tree: { sha: sha('c') } });
      if (init.method === 'POST') postCount++;
      return jsonResponse({});
    },
  });
  await assert.rejects(() => store.commitJsonBatch({
    expectedHeadSha: sha('a'), message: 'stale write',
    writes: [{ path: 'users/12345/profile.json', value: { revision: 1 } }],
  }), GitHubDataConflictError);
  assert.equal(postCount, 0);
});

test('non-fast-forward ref update is surfaced as a concurrency conflict', async () => {
  const store = createGitHubDataStore({
    token: 'token', ownerGitHubId: '12345',
    fetchImpl: async (url, init = {}) => {
      const u = String(url);
      if (u.endsWith('/git/ref/heads/main')) return jsonResponse({ object: { sha: sha('a') } });
      if (u.endsWith('/git/commits/' + sha('a'))) return jsonResponse({ tree: { sha: sha('b') } });
      if (u.endsWith('/git/blobs')) return jsonResponse({ sha: sha('c') });
      if (u.endsWith('/git/trees')) return jsonResponse({ sha: sha('d') });
      if (u.endsWith('/git/commits')) return jsonResponse({ sha: sha('e') });
      if (init.method === 'PATCH') return jsonResponse({ message: 'Update is not a fast forward' }, 422);
      throw new Error('Unexpected URL: ' + u);
    },
  });
  await assert.rejects(() => store.commitJsonBatch({
    expectedHeadSha: sha('a'), message: 'race',
    writes: [{ path: 'users/12345/profile.json', value: { revision: 1 } }],
  }), GitHubDataConflictError);
});
