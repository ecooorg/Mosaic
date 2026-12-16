export const MOSAIC_DATA_REPOSITORY = 'ecooorg/Mosaic-data';
export const MOSAIC_DATA_REPOSITORY_ID = '1497525425';
const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const API_ROOT = 'https://api.github.com';
const STATE_KEY = 'mosaic.github.pkce.state';
const VERIFIER_KEY = 'mosaic.github.pkce.verifier';
const CREATED_KEY = 'mosaic.github.pkce.createdAt';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type AuthOptions = {
  clientId: string;
  exchangeCode: (input: { code: string; redirectUri: string; codeVerifier: string; repositoryId: string }) => Promise<Record<string, unknown>>;
  redirectUri: string;
  fetchImpl?: typeof fetch;
  storage?: StorageLike;
  cryptoImpl?: Crypto;
  now?: () => number;
};
type UserSession = { userId: string; login: string; expiresAt: number | null };

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function randomVerifier(cryptoImpl: Crypto): string {
  const bytes = new Uint8Array(32);
  cryptoImpl.getRandomValues(bytes);
  return base64Url(bytes);
}
async function challengeFor(verifier: string, cryptoImpl: Crypto): Promise<string> {
  const digest = await cryptoImpl.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export function createGitHubAuthBrokerExchange(options: { brokerUrl: string; fetchImpl?: typeof fetch }) {
  const brokerUrl = new URL(options.brokerUrl);
  if (brokerUrl.protocol !== 'https:') throw new TypeError('GitHub auth broker URL must use HTTPS.');
  const fetchImpl = options.fetchImpl ?? fetch;
  return async (input: { code: string; redirectUri: string; codeVerifier: string; repositoryId: string }) => {
    if (input.repositoryId !== MOSAIC_DATA_REPOSITORY_ID) throw new TypeError('Unexpected GitHub data repository ID.');
    const response = await fetchImpl(brokerUrl.toString(), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: input.code, redirectUri: input.redirectUri, codeVerifier: input.codeVerifier }),
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({})) as Record<string, unknown>;
      const code = String(failure.code || 'BROKER_HTTP_ERROR');
      throw new Error('GitHub authorization broker returned ' + response.status + ' (' + code + '). ' + String(failure.error || 'Check the broker deployment and GitHub App configuration.'));
    }
    const payload = await response.json() as Record<string, unknown>;
    if (typeof payload.access_token !== 'string' || payload.token_type !== 'bearer') {
      throw new Error('GitHub auth broker returned an invalid token response.');
    }
    return payload;
  };
}

export class GitHubAppAuthError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'GitHubAppAuthError';
  }
}

/**
 * Browser-only GitHub App web authorization.
 * GitHub's OAuth token endpoint is not CORS-readable from the GitHub Pages origin.
 * Token exchange must therefore be supplied by a server-side broker; the client
 * secret stays there. User access tokens are held only in this closure.
 */
export function createGitHubAppAuth(options: AuthOptions) {
  const clientId = String(options.clientId || '').trim();
  const redirectUri = String(options.redirectUri || '').trim();
  if (!clientId || !redirectUri || typeof options.exchangeCode !== 'function') {
    throw new TypeError('GitHub App client ID, exact callback URL and a server-side token-exchange broker are required.');
  }
  const redirect = new URL(redirectUri);
  if (redirect.protocol !== 'https:' && redirect.hostname !== 'localhost') {
    throw new TypeError('GitHub App callback URL must use HTTPS.');
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const storage = options.storage ?? sessionStorage;
  const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
  const now = options.now ?? Date.now;
  let accessToken: string | null = null;
  let session: UserSession | null = null;

  function clearPendingLogin() {
    storage.removeItem(STATE_KEY);
    storage.removeItem(VERIFIER_KEY);
    storage.removeItem(CREATED_KEY);
  }
  function clearSession() {
    accessToken = null;
    session = null;
  }
  function currentSession(): UserSession | null {
    if (session?.expiresAt !== null && session?.expiresAt !== undefined && session.expiresAt <= now()) {
      clearSession();
    }
    return session;
  }

  async function beginLogin(): Promise<string> {
    clearPendingLogin();
    const state = randomVerifier(cryptoImpl);
    const verifier = randomVerifier(cryptoImpl);
    const challenge = await challengeFor(verifier, cryptoImpl);
    storage.setItem(STATE_KEY, state);
    storage.setItem(VERIFIER_KEY, verifier);
    storage.setItem(CREATED_KEY, String(now()));
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', challenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('allow_signup', 'false');
    return url.toString();
  }

  async function completeLogin(search: string | URLSearchParams): Promise<UserSession> {
    const params = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search;
    const code = String(params.get('code') || '');
    const returnedState = String(params.get('state') || '');
    const error = String(params.get('error') || '');
    const expectedState = storage.getItem(STATE_KEY) || '';
    const verifier = storage.getItem(VERIFIER_KEY) || '';
    const createdAt = Number(storage.getItem(CREATED_KEY) || 0);
    clearPendingLogin();

    if (error) throw new GitHubAppAuthError('AUTHORIZATION_DENIED', 'GitHub authorization was not completed.');
    if (!code || code.length > 2048 || !returnedState || !expectedState || returnedState !== expectedState || !verifier) {
      throw new GitHubAppAuthError('INVALID_OAUTH_STATE', 'GitHub authorization state could not be verified. Start sign-in again.');
    }
    if (!Number.isFinite(createdAt) || createdAt <= 0 || now() - createdAt > 10 * 60 * 1000) {
      throw new GitHubAppAuthError('OAUTH_STATE_EXPIRED', 'GitHub sign-in expired. Start sign-in again.');
    }

    let tokenData: Record<string, unknown>;
    try {
      tokenData = await options.exchangeCode({
        code,
        redirectUri,
        codeVerifier: verifier,
        repositoryId: MOSAIC_DATA_REPOSITORY_ID,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'The server-side GitHub token-exchange broker could not complete sign-in.';
      throw new GitHubAppAuthError('TOKEN_EXCHANGE_FAILED', detail);
    }
    if (tokenData.error || typeof tokenData.access_token !== 'string' || tokenData.token_type !== 'bearer') {
      throw new GitHubAppAuthError('TOKEN_EXCHANGE_FAILED', 'GitHub did not return a valid user access token.');
    }

    const token = tokenData.access_token;
    const expiresIn = Number(tokenData.expires_in);
    const expiresAt = Number.isFinite(expiresIn) && expiresIn > 0 ? now() + expiresIn * 1000 : null;
    const authHeaders = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const userResponse = await fetchImpl(API_ROOT + '/user', { headers: authHeaders });
    if (!userResponse.ok) throw new GitHubAppAuthError('USER_LOOKUP_FAILED', 'GitHub could not verify the signed-in user.');
    const user = await userResponse.json() as Record<string, unknown>;
    if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0 || typeof user.login !== 'string') {
      throw new GitHubAppAuthError('USER_LOOKUP_FAILED', 'GitHub returned an invalid user identity.');
    }

    const repoResponse = await fetchImpl(API_ROOT + '/repos/' + MOSAIC_DATA_REPOSITORY, { headers: authHeaders });
    if (!repoResponse.ok) throw new GitHubAppAuthError('DATA_REPOSITORY_UNAVAILABLE', 'The signed-in account cannot access the private data repository.');
    const repository = await repoResponse.json() as Record<string, any>;
    if (String(repository.id) !== MOSAIC_DATA_REPOSITORY_ID || repository.private !== true ||
        repository.permissions?.pull !== true || repository.permissions?.push !== true) {
      throw new GitHubAppAuthError('DATA_REPOSITORY_PERMISSION', 'The GitHub App token must have read and write access to the private Mosaic-data repository.');
    }

    accessToken = token;
    session = { userId: String(user.id), login: user.login, expiresAt };
    return { ...session };
  }

  function getAccessToken(): string | null {
    currentSession();
    return accessToken;
  }
  function getSession(): UserSession | null {
    const value = currentSession();
    return value ? { ...value } : null;
  }

  return Object.freeze({ beginLogin, completeLogin, getAccessToken, getSession, clearSession });
}
