import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubPatAuth, GitHubPatAuthError, MOSAIC_DATA_REPOSITORY_ID } from '../src/platform/githubPatAuth.ts';

const GOOD = 'github_pat_' + 'A'.repeat(40);
const CLASSIC = 'ghp_' + 'a'.repeat(36);
function fetchFor({ user = { id: 42, login: 'owner' }, userStatus = 200, repo = { id: MOSAIC_DATA_REPOSITORY_ID, private: true, permissions: { push: true } }, repoStatus = 200 } = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    if (String(url).endsWith('/user')) return new Response(JSON.stringify(user), { status: userStatus });
    if (String(url).endsWith('/repos/ecooorg/Mosaic-data')) return new Response(JSON.stringify(repo), { status: repoStatus });
    throw new Error('Unexpected request ' + url);
  };
  return { impl, calls };
}

test('accepts a fine-grained token scoped to the private Mosaic-data repository and keeps it in memory only', async () => {
  const { impl, calls } = fetchFor();
  const auth = createGitHubPatAuth({ fetchImpl: impl });
  assert.equal(auth.getAccessToken(), '');
  const session = await auth.signIn('  ' + GOOD + ' ');
  assert.deepEqual(session, { userId: '42', login: 'owner' });
  assert.equal(auth.getAccessToken(), GOOD);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.auth === 'Bearer ' + GOOD));
  auth.clearSession();
  assert.equal(auth.getAccessToken(), '');
  assert.equal(auth.getSession(), null);
});

test('accepts classic PATs and verifies them against the private data repository', async () => {
  const { impl, calls } = fetchFor();
  const auth = createGitHubPatAuth({ fetchImpl: impl });
  const session = await auth.signIn(CLASSIC);
  assert.deepEqual(session, { userId: '42', login: 'owner' });
  assert.equal(auth.getAccessToken(), CLASSIC);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.auth === 'Bearer ' + CLASSIC));
});

test('rejects malformed tokens before making any network request', async () => {
  const auth = createGitHubPatAuth({ fetchImpl: async () => { throw new Error('must not call network'); } });
  for (const bad of ['', 'github_pat_short', 'ghp_short', 'not a token']) {
    await assert.rejects(() => auth.signIn(bad), (error) => error instanceof GitHubPatAuthError && error.code === 'TOKEN_FORMAT');
  }
});

test('rejects wrong repository identity, public repository, missing push access and rejected tokens', async () => {
  const cases = [
    [{ userStatus: 401 }, 'TOKEN_REJECTED'],
    [{ repoStatus: 404 }, 'REPOSITORY_ACCESS'],
    [{ repo: { id: 1, private: true, permissions: { push: true } } }, 'REPOSITORY_MISMATCH'],
    [{ repo: { id: MOSAIC_DATA_REPOSITORY_ID, private: false, permissions: { push: true } } }, 'REPOSITORY_MISMATCH'],
    [{ repo: { id: MOSAIC_DATA_REPOSITORY_ID, private: true, permissions: { push: false } } }, 'REPOSITORY_ACCESS'],
  ];
  for (const [config, code] of cases) {
    const auth = createGitHubPatAuth({ fetchImpl: fetchFor(config).impl });
    await assert.rejects(() => auth.signIn(GOOD), (error) => error.code === code, code);
    assert.equal(auth.getAccessToken(), '', 'token must not be retained after a failed sign-in');
  }
});
