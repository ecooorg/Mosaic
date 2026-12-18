import test from 'node:test';
import assert from 'node:assert/strict';
import { handleGitHubAuthRequest } from '../src/platform/githubAuthBrokerWorker.ts';

const origin = 'https://ecooorg.github.io';
const env = {
  ALLOWED_ORIGIN: origin,
  CALLBACK_URL: origin + '/Mosaic/auth/callback',
  APP_CLIENT_ID: 'app-client-id',
  APP_CLIENT_SECRET: 'app-client-secret',
  AUTH_IP_RATE_LIMITER: { limit: async () => ({ success: true }) },
  AUTH_USER_RATE_LIMITER: { limit: async () => ({ success: true }) },
};
function request(body, options = {}) {
  const method = options.method || 'POST';
  const payload = body && typeof body === 'object' ? { redirectUri: env.CALLBACK_URL, ...body } : body;
  return new Request('https://broker.example/auth', {
    method,
    headers: { Origin: options.origin || origin, 'CF-Connecting-IP': options.ip === undefined ? '203.0.113.10' : options.ip, 'Content-Type': options.contentType || 'application/json', ...(options.headers || {}) },
    ...(payload === undefined || method === 'GET' || method === 'HEAD' ? {} : { body: JSON.stringify(payload) }),
  });
}
function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

test('preflight allows only the exact GitHub Pages origin and the minimal browser headers', async () => {
  const response = await handleGitHubAuthRequest(request(undefined, { method: 'OPTIONS' }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assert.equal(response.headers.get('Cache-Control'), null);
  const denied = await handleGitHubAuthRequest(request(undefined, { method: 'OPTIONS', origin: 'https://attacker.example' }), env);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
});

test('token exchange keeps the App secret server-side, passes PKCE and repository_id, and returns only after repo verification', async () => {
  const calls = [];
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env, async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === 'https://github.com/login/oauth/access_token') return jsonResponse({ access_token: 'ghu_short_lived', token_type: 'bearer', expires_in: 28800 });
    if (String(url) === 'https://api.github.com/user') return jsonResponse({ id: 42, login: 'mosaic-user' });
    return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: true } });
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0');
  const result = await response.json();
  assert.equal(result.access_token, 'ghu_short_lived');
  assert.deepEqual(result.user, { id: '42', login: 'mosaic-user' });
  const form = new URLSearchParams(calls[0].init.body);
  assert.equal(form.get('client_secret'), 'app-client-secret');
  assert.equal(form.get('code_verifier'), 'A'.repeat(43));
  assert.equal(form.get('repository_id'), '1497525425');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer ghu_short_lived');
});

test('fails closed when either rate-limit binding is missing, unavailable, or exceeded', async () => {
  const noBinding = { ...env };
  delete noBinding.AUTH_IP_RATE_LIMITER;
  const missing = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), noBinding);
  assert.equal(missing.status, 503);
  assert.equal((await missing.json()).code, 'RATE_LIMITER_NOT_CONFIGURED');

  const unavailable = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), {
    ...env, AUTH_IP_RATE_LIMITER: { limit: async () => { throw new Error('internal'); } },
  });
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).code, 'RATE_LIMITER_UNAVAILABLE');

  let ipKey = '';
  const ipLimited = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), {
    ...env, AUTH_IP_RATE_LIMITER: { limit: async ({ key }) => { ipKey = key; return { success: false }; } },
  });
  assert.equal(ipLimited.status, 429);
  assert.equal(ipLimited.headers.get('Retry-After'), '60');
  assert.equal(ipKey, 'github-auth-ip:203.0.113.10');

  let userKey = '';
  const userLimited = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), {
    ...env, AUTH_USER_RATE_LIMITER: { limit: async ({ key }) => { userKey = key; return { success: false }; } },
  }, async (url) => {
    if (String(url).includes('access_token')) return jsonResponse({ access_token: 'ghu_limited', token_type: 'bearer' });
    if (String(url).endsWith('/user')) return jsonResponse({ id: 42, login: 'mosaic-user' });
    return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: true } });
  });
  assert.equal(userLimited.status, 429);
  assert.equal(userLimited.headers.get('Retry-After'), '60');
  assert.equal(userKey, 'github-user:42');
});

test('rejects wrong origin, method, media type, malformed code and oversized payload', async () => {
  assert.equal((await handleGitHubAuthRequest(request({ code: 'x', codeVerifier: 'A'.repeat(43) }, { origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await handleGitHubAuthRequest(request({}, { method: 'GET' }), env)).status, 405);
  assert.equal((await handleGitHubAuthRequest(request({}, { contentType: 'text/plain' }), env)).status, 415);
  assert.equal((await handleGitHubAuthRequest(request({ code: 'x', codeVerifier: 'short' }), env)).status, 400);
  const oversized = new Request('https://broker.example/auth', { method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '203.0.113.10', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x'.repeat(5000), codeVerifier: 'A'.repeat(43) }) });
  assert.equal((await handleGitHubAuthRequest(oversized, env)).status, 413);
});

test('rejects a missing edge client IP before contacting GitHub', async () => {
  let calls = 0;
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }, { ip: '' }), env, async () => {
    calls++;
    return jsonResponse({});
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'RATE_LIMITER_UNAVAILABLE');
  assert.equal(calls, 0);
});

test('rejects callback URL mismatch before exchanging the authorization code', async () => {
  let calls = 0;
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43), redirectUri: 'https://attacker.example/callback' }), env, async () => {
    calls++;
    return jsonResponse({});
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'CALLBACK_MISMATCH');
  assert.equal(calls, 0);
});

test('rejects a user token without access to the exact private data repository', async () => {
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env, async (url) => {
    if (String(url).includes('access_token')) return jsonResponse({ access_token: 'ghu_read_only', token_type: 'bearer' });
    if (String(url).endsWith('/user')) return jsonResponse({ id: 42, login: 'read-only' });
    return jsonResponse({ id: 1497525425, private: true, permissions: { pull: true, push: false } });
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'DATA_REPOSITORY_PERMISSION');
});

test('does not reveal upstream token or response details on exchange failure', async () => {
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env, async () => jsonResponse({ error: 'bad_verification_code', error_description: 'sensitive upstream detail' }, 200));
  const text = await response.text();
  assert.equal(response.status, 401);
  assert.equal(text.includes('sensitive upstream detail'), false);
  assert.equal(text.includes('app-client-secret'), false);
});


test('classifies invalid GitHub App credentials without exposing upstream descriptions', async () => {
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env,
    async () => jsonResponse({ error: 'incorrect_client_credentials', error_description: 'never expose this detail' }, 200));
  assert.equal(response.status, 502);
  assert.equal((await response.json()).code, 'BROKER_CLIENT_CREDENTIALS_INVALID');
  assert.equal(await response.text().catch(() => ''), '');
});

test('classifies rejected one-time authorization codes', async () => {
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env,
    async () => jsonResponse({ error: 'bad_verification_code' }, 200));
  assert.equal(response.status, 401);
  const payload = await response.json();
  assert.equal(payload.code, 'TOKEN_EXCHANGE_FAILED');
  assert.match(payload.error, /fresh sign-in/i);
});


test('explains when the GitHub App installation cannot access the private data repository', async () => {
  const response = await handleGitHubAuthRequest(request({ code: 'one-time-code', codeVerifier: 'A'.repeat(43) }), env,
    async () => jsonResponse({ error: 'installation_missing_access' }, 200));
  assert.equal(response.status, 403);
  const payload = await response.json();
  assert.equal(payload.code, 'APP_INSTALLATION_MISSING_ACCESS');
  assert.match(payload.error, /install.*ecooorg.*Mosaic-data/i);
});
