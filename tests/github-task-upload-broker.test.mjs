import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleTaskRequestUpload } from '../src/platform/githubAuthBrokerWorker.ts';

const origin = 'https://ecooorg.github.io';
const env = {
  ALLOWED_ORIGIN: origin,
  AUTH_IP_RATE_LIMITER: { limit: async () => ({ success: true }) },
  AUTH_USER_RATE_LIMITER: { limit: async () => ({ success: true }) },
};
function envelope(overrides = {}) {
  const now = Date.now();
  return {
    schemaVersion: 1,
    kind: 'mosaic.task.request',
    taskId: 'task_upload_123',
    ownerGitHubId: '42',
    revision: 0,
    idempotencyKey: 'idempotency-key-123456',
    taskType: 'chat.respond',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 30 * 60 * 1000).toISOString(),
    payload: { text: 'private user prompt' },
    ...overrides,
  };
}
function makeRequest(value, options = {}) {
  return new Request('https://broker.example/task-request', {
    method: options.method || 'POST',
    headers: {
      Origin: options.origin || origin,
      'Content-Type': options.contentType || 'application/json',
      'CF-Connecting-IP': '203.0.113.20',
      ...(options.token === false ? {} : { Authorization: 'Bearer ghu_user_token' }),
    },
    ...(options.method === 'OPTIONS' ? {} : { body: JSON.stringify(value) }),
  });
}
function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

test('task upload preflight allows Authorization only for the exact Pages origin', async () => {
  const response = await handleTaskRequestUpload(makeRequest(undefined, { method: 'OPTIONS' }), env);
  assert.equal(response.status, 204);
  assert.match(response.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  const denied = await handleTaskRequestUpload(makeRequest(undefined, { method: 'OPTIONS', origin: 'https://attacker.example' }), env);
  assert.equal(denied.status, 403);
});

test('uploads a validated private request asset and returns only opaque metadata', async () => {
  const value = envelope();
  const bytes = Buffer.from(JSON.stringify(value));
  const calls = [];
  const response = await handleTaskRequestUpload(makeRequest(value), env, async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/user')) return jsonResponse({ id: 42, login: 'mosaic-user' });
    if (String(url).endsWith('/repos/ecooorg/Mosaic-data')) return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: true } });
    if (String(url).endsWith('/releases')) return jsonResponse({ id: 987, upload_url: 'https://uploads.github.com/repos/ecooorg/Mosaic-data/releases/987/assets{?name,label}' });
    if (String(url).startsWith('https://uploads.github.com/')) return jsonResponse({ id: 654, name: 'request.json' });
    throw new Error('unexpected request');
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['requestAssetId', 'requestSha256', 'success', 'taskId']);
  assert.equal(result.requestAssetId, 654);
  assert.equal(result.taskId, value.taskId);
  assert.equal(result.requestSha256, 'sha256:' + createHash('sha256').update(bytes).digest('hex'));
  assert.equal(calls.length, 4);
  assert.equal(calls[2].init.method, 'POST');
  assert.equal(JSON.parse(calls[2].init.body).draft, true);
  assert.equal(calls[3].init.headers.Authorization, 'Bearer ghu_user_token');
});

test('rejects owner mismatch, secret-bearing payloads and missing token before asset creation', async () => {
  let upstreamCalls = 0;
  const fetchImpl = async () => { upstreamCalls++; return jsonResponse({ id: 42, login: 'mosaic-user' }); };
  const wrongOwner = await handleTaskRequestUpload(makeRequest(envelope({ ownerGitHubId: '43' })), env, fetchImpl);
  assert.equal(wrongOwner.status, 403);
  assert.equal((await wrongOwner.json()).code, 'TASK_OWNER_MISMATCH');
  assert.equal(upstreamCalls, 1);

  upstreamCalls = 0;
  const secret = await handleTaskRequestUpload(makeRequest(envelope({ payload: { text: 'x', api_key: 'not allowed' } })), env, fetchImpl);
  assert.equal(secret.status, 400);
  assert.equal(upstreamCalls, 0);

  const noToken = await handleTaskRequestUpload(makeRequest(envelope(), { token: false }), env, fetchImpl);
  assert.equal(noToken.status, 401);
});

test('requires private repository write access and fails closed on upload failure', async () => {
  const readOnly = await handleTaskRequestUpload(makeRequest(envelope()), env, async (url) => {
    if (String(url).endsWith('/user')) return jsonResponse({ id: 42, login: 'mosaic-user' });
    return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: false } });
  });
  assert.equal(readOnly.status, 403);
  assert.equal((await readOnly.json()).code, 'DATA_REPOSITORY_PERMISSION');

  const failed = await handleTaskRequestUpload(makeRequest(envelope()), env, async (url, init = {}) => {
    if (String(url).endsWith('/user')) return jsonResponse({ id: 42, login: 'mosaic-user' });
    if (String(url).endsWith('/repos/ecooorg/Mosaic-data')) return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: true } });
    if (String(url).endsWith('/releases')) return jsonResponse({ id: 987, upload_url: 'https://uploads.github.com/repos/ecooorg/Mosaic-data/releases/987/assets{?name,label}' });
    if (String(url).startsWith('https://uploads.github.com/')) return jsonResponse({ message: 'private upstream detail' }, 500);
    return new Response(null, { status: 204 });
  });
  assert.equal(failed.status, 502);
  assert.equal((await failed.text()).includes('private upstream detail'), false);
});

test('limits the address before reading the body and never keys a bucket on an unverified token', async () => {
  const keys = [];
  const limiter = { limit: async ({ key }) => { keys.push(key); return { success: true }; } };
  let read = false;
  const body = new ReadableStream({ pull() { read = true; } }, { highWaterMark: 0 });
  const refused = await handleTaskRequestUpload(new Request('https://broker.example/task-request', {
    method: 'POST', body, duplex: 'half',
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer random-token', 'CF-Connecting-IP': '203.0.113.21' },
  }), { ...env, AUTH_IP_RATE_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal(refused.status, 429);
  assert.equal(read, false);
  const response = await handleTaskRequestUpload(makeRequest(envelope()), { ...env, AUTH_IP_RATE_LIMITER: limiter, AUTH_USER_RATE_LIMITER: limiter }, async (url) => {
    if (String(url).endsWith('/user')) return jsonResponse({}, 401);
    throw new Error('unexpected request');
  });
  assert.equal(response.status, 401);
  assert.deepEqual(keys, ['mosaic-task-ip:203.0.113.20'], 'no per-token or per-user bucket before GitHub confirms the user');
});

test('rejects an oversized body without Content-Length after a bounded read', async () => {
  let pulled = 0;
  const body = new ReadableStream({ pull(controller) { pulled++; if (pulled > 500) return controller.close(); controller.enqueue(new Uint8Array(65536)); } });
  const response = await handleTaskRequestUpload(new Request('https://broker.example/task-request', {
    method: 'POST', body, duplex: 'half',
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer t', 'CF-Connecting-IP': '203.0.113.22' },
  }), env);
  assert.equal(response.status, 413);
  assert.ok(pulled < 100, 'stream cancelled early, pulled ' + pulled);
});
