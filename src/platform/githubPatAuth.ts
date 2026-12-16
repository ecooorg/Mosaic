/**
 * GitHub-only sign-in for the single-owner deployment. The PAT is validated against the
 * immutable private Mosaic-data repository before it is held in memory.
 */
export const MOSAIC_DATA_REPOSITORY_ID = 1497525425;
const API = 'https://api.github.com';

export type GitHubPatSession = { userId: string; login: string };

export class GitHubPatAuthError extends Error {
  constructor(
    readonly code: 'TOKEN_FORMAT' | 'TOKEN_REJECTED' | 'GITHUB_RATE_LIMITED' | 'GITHUB_POLICY_BLOCK' | 'REPOSITORY_ACCESS' | 'REPOSITORY_MISMATCH' | 'NETWORK',
    message: string,
  ) {
    super(message);
    this.name = 'GitHubPatAuthError';
  }
}

export function createGitHubPatAuth(options: { fetchImpl?: typeof fetch } = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  let token = '';
  let session: GitHubPatSession | null = null;

  async function get(endpoint: string, secret: string): Promise<Response> {
    try {
      return await fetchImpl(API + endpoint, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + secret,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Mosaic-GitHub-Login',
        },
      });
    } catch {
      throw new GitHubPatAuthError('NETWORK', 'Could not reach GitHub. Check the connection and try again.');
    }
  }

  function explainGitHubFailure(response: Response, operation: string): never {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const retryAfter = response.headers.get('retry-after');
    const reset = response.headers.get('x-ratelimit-reset');
    if (response.status === 429 || (response.status === 403 && (remaining === '0' || Boolean(retryAfter)))) {
      const until = reset && Number.isFinite(Number(reset)) ? new Date(Number(reset) * 1000).toLocaleTimeString() : '';
      throw new GitHubPatAuthError('GITHUB_RATE_LIMITED',
        'GitHub temporarily rate-limited sign-in while ' + operation + '. This does not mean the token is invalid.' +
        (until ? ' Try again after ' + until + '.' : retryAfter ? ' Retry after ' + retryAfter + ' seconds.' : ' Wait a few minutes before retrying.'));
    }
    if (response.status === 403) {
      throw new GitHubPatAuthError('GITHUB_POLICY_BLOCK',
        'GitHub blocked the ' + operation + ' request (HTTP 403). Check organization token policy or SSO authorization; the token may still be valid.');
    }
    if (response.status === 401) {
      throw new GitHubPatAuthError('TOKEN_REJECTED',
        'GitHub returned HTTP 401 for the token identity check. GitHub is not accepting this credential; verify that it is active and copied in full.');
    }
    throw new GitHubPatAuthError('TOKEN_REJECTED',
      'GitHub returned HTTP ' + response.status + ' while ' + operation + '. This is not enough to conclude that the token is expired.');
  }

  async function signIn(rawToken: string): Promise<GitHubPatSession> {
    const candidate = String(rawToken ?? '').trim();
    const fineGrained = /^github_pat_[A-Za-z0-9_]{20,250}$/.test(candidate);
    const classic = /^ghp_[A-Za-z0-9]{20,250}$/.test(candidate);
    if (!fineGrained && !classic) {
      throw new GitHubPatAuthError('TOKEN_FORMAT', 'Paste the complete GitHub token value. Supported formats: fine-grained github_pat_… and classic ghp_….');
    }
    const userResponse = await get('/user', candidate);
    if (!userResponse.ok) explainGitHubFailure(userResponse, 'checking the token identity');
    const user = await userResponse.json() as { id?: number; login?: string };
    if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0 || typeof user.login !== 'string') {
      throw new GitHubPatAuthError('TOKEN_REJECTED', 'GitHub returned an invalid user record.');
    }
    const repoResponse = await get('/repos/ecooorg/Mosaic-data', candidate);
    if (!repoResponse.ok) {
      if (repoResponse.status === 403 || repoResponse.status === 404) {
        throw new GitHubPatAuthError('REPOSITORY_ACCESS', 'GitHub authenticated the token, but it cannot access private ecooorg/Mosaic-data. Check repository selection, organization approval, and Contents permissions.');
      }
      explainGitHubFailure(repoResponse, 'checking access to private ecooorg/Mosaic-data');
    }
    const repo = await repoResponse.json() as { id?: number; private?: boolean; permissions?: { push?: boolean } };
    if (repo.id !== MOSAIC_DATA_REPOSITORY_ID || repo.private !== true) {
      throw new GitHubPatAuthError('REPOSITORY_MISMATCH', 'The repository identity or visibility is not the expected private Mosaic-data repository.');
    }
    if (repo.permissions?.push !== true) {
      throw new GitHubPatAuthError('REPOSITORY_ACCESS', 'The token needs Contents read and write access to private Mosaic-data.');
    }
    token = candidate;
    session = { userId: String(user.id), login: user.login };
    return session;
  }

  return Object.freeze({
    signIn,
    getSession: () => session,
    getAccessToken: () => (session ? token : ''),
    clearSession: () => { token = ''; session = null; },
  });
}
