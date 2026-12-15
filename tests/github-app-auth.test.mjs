import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubAppAuth, createGitHubAuthBrokerExchange, GitHubAppAuthError, MOSAIC_DATA_REPOSITORY_ID } from '../src/platform/githubAppAuth.ts';

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('GitHub App login builds a state-bound S256 PKCE authorization URL', async () => {
  const storage = new MemoryStorage();
  const auth = createGitHubAppAuth({
    clientId: 'client-id',
    redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    exchangeCode: async () => ({ access_token: 'ghu_unused', token_type: 'bearer' }),
    storage,
  });
  const url = new URL(await auth.beginLogin());
  assert.equal(url.origin + url.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(url.searchParams.get('client_id'), 'client-id');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://ecooorg.github.io/Mosaic/auth/callback');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(url.searchParams.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(url.searchParams.get('allow_signup'), 'false');
  assert.equal(storage.getItem('mosaic.github.pkce.state'), url.searchParams.get('state'));
  assert.ok(storage.getItem('mosaic.github.pkce.verifier'));
  assert.equal(storage.values.has('access_token'), false);
});

test('callback exchanges code with PKCE and repository_id, then keeps token in memory only', async () => {
  const storage = new MemoryStorage();
  const calls = [];
  let exchangeInput;
  const auth = createGitHubAppAuth({
    clientId: 'client-id',
    redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    storage,
    exchangeCode: async (input) => {
      exchangeInput = input;
      return { access_token: 'ghu_ephemeral_test_token', token_type: 'bearer', expires_in: 28800 };
    },
    fetchImpl: async (url, init = {}) => {
      calls.push({ url: String(url), init });
      if (String(url) === 'https://api.github.com/user') return response({ id: 42, login: 'mosaic-test-user' });
      if (String(url) === 'https://api.github.com/repos/ecooorg/Mosaic-data') return response({ id: Number(MOSAIC_DATA_REPOSITORY_ID), private: true, permissions: { pull: true, push: true } });
      throw new Error('Unexpected URL ' + url);
    },
  });
  await auth.beginLogin();
  const state = storage.getItem('mosaic.github.pkce.state');
  const verifier = storage.getItem('mosaic.github.pkce.verifier');
  const session = await auth.completeLogin('?code=temporary-code&state=' + encodeURIComponent(state));
  assert.deepEqual(session, { userId: '42', login: 'mosaic-test-user', expiresAt: session.expiresAt });
  assert.equal(auth.getAccessToken(), 'ghu_ephemeral_test_token');
  assert.equal(storage.getItem('mosaic.github.pkce.verifier'), null);
  assert.equal([...storage.values.values()].some(value => String(value).includes('ghu_ephemeral_test_token')), false);
  assert.deepEqual(exchangeInput, { code: 'temporary-code', redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback', codeVerifier: verifier, repositoryId: MOSAIC_DATA_REPOSITORY_ID });
  assert.equal(calls[0].url, 'https://api.github.com/user');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ghu_ephemeral_test_token');
});

test('callback rejects state mismatch before sending a token exchange request', async () => {
  const storage = new MemoryStorage();
  let calls = 0;
  const auth = createGitHubAppAuth({
    clientId: 'id', redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    exchangeCode: async () => ({ access_token: 'ghu_read_only', token_type: 'bearer' }),
    storage, fetchImpl: async () => { calls++; return response({}); },
  });
  await auth.beginLogin();
  await assert.rejects(() => auth.completeLogin('?code=abc&state=attacker'), (error) => error instanceof GitHubAppAuthError && error.code === 'INVALID_OAUTH_STATE');
  assert.equal(calls, 0);
});

test('callback rejects a token without write access to the exact private data repository', async () => {
  const storage = new MemoryStorage();
  const auth = createGitHubAppAuth({
    clientId: 'id', redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    exchangeCode: async () => ({ access_token: 'ghu_read_only', token_type: 'bearer' }),
    storage, fetchImpl: async (url) => {
      if (String(url).endsWith('/user')) return response({ id: 42, login: 'read-only' });
      return response({ id: Number(MOSAIC_DATA_REPOSITORY_ID), private: true, permissions: { pull: true, push: false } });
    },
  });
  await auth.beginLogin();
  const state = storage.getItem('mosaic.github.pkce.state');
  await assert.rejects(() => auth.completeLogin('?code=abc&state=' + state), (error) => error.code === 'DATA_REPOSITORY_PERMISSION');
  assert.equal(auth.getAccessToken(), null);
});

test('expired in-memory access tokens are discarded and never refreshed from storage', async () => {
  const storage = new MemoryStorage();
  let now = 1000;
  const auth = createGitHubAppAuth({
    clientId: 'id', redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    exchangeCode: async () => ({ access_token: 'ghu_short_lived', token_type: 'bearer', expires_in: 1 }),
    storage, now: () => now,
    fetchImpl: async (url) => {
      if (String(url).endsWith('/user')) return response({ id: 42, login: 'tester' });
      return response({ id: Number(MOSAIC_DATA_REPOSITORY_ID), private: true, permissions: { pull: true, push: true } });
    },
  });
  await auth.beginLogin();
  const state = storage.getItem('mosaic.github.pkce.state');
  await auth.completeLogin('?code=abc&state=' + state);
  assert.equal(auth.getAccessToken(), 'ghu_short_lived');
  now += 1001;
  assert.equal(auth.getAccessToken(), null);
  assert.equal(auth.getSession(), null);
});

test('broker exchange sends only code, callback and PKCE verifier over HTTPS', async () => {
  let call;
  const exchange = createGitHubAuthBrokerExchange({
    brokerUrl: 'https://auth-broker.example/exchange',
    fetchImpl: async (url, init) => {
      call = { url: String(url), init };
      return response({ access_token: 'ghu_brokered', token_type: 'bearer', expires_in: 3600 });
    },
  });
  const result = await exchange({
    code: 'one-time-code',
    redirectUri: 'https://ecooorg.github.io/Mosaic/auth/callback',
    codeVerifier: 'A'.repeat(43),
    repositoryId: MOSAIC_DATA_REPOSITORY_ID,
  });
  assert.equal(result.access_token, 'ghu_brokered');
  assert.equal(call.url, 'https://auth-broker.example/exchange');
  const body = JSON.parse(call.init.body);
  assert.deepEqual(Object.keys(body).sort(), ['code', 'codeVerifier', 'redirectUri'].sort());
  assert.equal(JSON.stringify(body).includes('client_secret'), false);
  assert.equal(JSON.stringify(body).includes('repository_id'), false);
  assert.throws(() => createGitHubAuthBrokerExchange({ brokerUrl: 'http://insecure.example' }), /HTTPS/);
});
