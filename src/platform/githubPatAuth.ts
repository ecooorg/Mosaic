/**
 * GitHub-only sign-in for the single-owner deployment: a fine-grained personal access token limited to the private
 * Mosaic-data repository. The token lives in memory only (never localStorage/IndexedDB/URL) and is validated against
 * the immutable repository ID before use. Classic tokens are refused because they cannot be limited to one repository.
 */
export const MOSAIC_DATA_REPOSITORY_ID = 1497525425;
const API = 'https://api.github.com';

export type GitHubPatSession = { userId: string; login: string };

export class GitHubPatAuthError extends Error {
  constructor(readonly code: 'TOKEN_FORMAT' | 'TOKEN_REJECTED' | 'REPOSITORY_ACCESS' | 'REPOSITORY_MISMATCH' | 'NETWORK', message: string) {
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
        headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + secret, 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch {
      throw new GitHubPatAuthError('NETWORK', 'Could not reach GitHub.');
    }
  }

  async function signIn(rawToken: string): Promise<GitHubPatSession> {
    const candidate = String(rawToken ?? '').trim();
    if (!/^github_pat_[A-Za-z0-9_]{20,250}$/.test(candidate)) {
      throw new GitHubPatAuthError('TOKEN_FORMAT', 'Use a fine-grained personal access token (github_pat_…) limited to the Mosaic-data repository.');
    }
    const userResponse = await get('/user', candidate);
    if (!userResponse.ok) throw new GitHubPatAuthError('TOKEN_REJECTED', 'GitHub rejected this token.');
    const user = await userResponse.json() as { id?: number; login?: string };
    if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0 || typeof user.login !== 'string') {
      throw new GitHubPatAuthError('TOKEN_REJECTED', 'GitHub returned an invalid user record.');
    }
    const repoResponse = await get('/repos/ecooorg/Mosaic-data', candidate);
    if (!repoResponse.ok) throw new GitHubPatAuthError('REPOSITORY_ACCESS', 'This token cannot access the private Mosaic-data repository.');
    const repo = await repoResponse.json() as { id?: number; private?: boolean; permissions?: { push?: boolean } };
    if (repo.id !== MOSAIC_DATA_REPOSITORY_ID || repo.private !== true) {
      throw new GitHubPatAuthError('REPOSITORY_MISMATCH', 'The repository identity or visibility is not the expected private Mosaic-data repository.');
    }
    if (repo.permissions?.push !== true) {
      throw new GitHubPatAuthError('REPOSITORY_ACCESS', 'The token needs Contents and Actions read/write access to Mosaic-data.');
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
