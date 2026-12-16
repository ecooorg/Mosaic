/**
 * Minimal browser-side adapter for the private Mosaic-data JSON document store.
 * The caller supplies a short-lived GitHub user token in memory and the authenticated
 * user's immutable numeric GitHub ID. Credentials are never persisted by this module.
 */
export const MOSAIC_DATA_REPOSITORY = 'ecooorg/Mosaic-data';
export const MOSAIC_DATA_BRANCH = 'main';
const API_ROOT = 'https://api.github.com';
const MAX_RECORD_BYTES = 256 * 1024;
const MAX_BATCH_BYTES = 1024 * 1024;
const MAX_BATCH_RECORDS = 25;

export class GitHubDataConflictError extends Error {
  readonly code = 'GITHUB_DATA_CONFLICT';
  constructor(message = 'Private data changed concurrently; reload and retry the operation.') {
    super(message);
    this.name = 'GitHubDataConflictError';
  }
}
export class GitHubDataApiError extends Error {
  constructor(readonly status: number, readonly endpoint: string) {
    super('GitHub data request failed (HTTP ' + status + ').');
    this.name = 'GitHubDataApiError';
  }
}
export class GitHubDataNotFoundError extends Error {
  readonly code = 'GITHUB_DATA_NOT_FOUND';
  constructor() {
    super('The requested private record does not exist.');
    this.name = 'GitHubDataNotFoundError';
  }
}

type JsonRecord = Record<string, unknown>;
type JsonWrite = { path: string; value: JsonRecord };
type StoreOptions = { token: string; ownerGitHubId: string | number; fetchImpl?: typeof fetch };

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
function decodeBase64Utf8(value: string): string {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
function assertSafeRecord(value: unknown, path: string): asserts value is JsonRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Private data records must be JSON objects.');
  }
  const forbidden = /(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|password|private[_-]?key|session[_-]?cookie)/i;
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const item of node) visit(item); return; }
    for (const [key, child] of Object.entries(node)) {
      if (forbidden.test(key)) throw new TypeError('Credential-like fields are forbidden in private data records.');
      visit(child);
    }
  };
  visit(value);
  const encoded = JSON.stringify(value);
  if (typeof encoded !== 'string') throw new TypeError('Record is not JSON serializable.');
  const size = new TextEncoder().encode(encoded).byteLength;
  if (size > MAX_RECORD_BYTES) throw new RangeError('Record exceeds the ' + MAX_RECORD_BYTES + '-byte limit.');
  if (path.endsWith('.jsonl')) throw new TypeError('JSONL append streams require a dedicated append-only writer.');
}
function validateRecordPath(path: string, ownerGitHubId: string): string {
  if (typeof path !== 'string' || path.length > 500 || path.includes('\\') || path.includes('\0')) {
    throw new TypeError('Invalid private record path.');
  }
  const segments = path.split('/');
  if (segments.some((part) => !part || part === '.' || part === '..' || !/^[A-Za-z0-9._-]+$/.test(part))) {
    throw new TypeError('Invalid private record path.');
  }
  if (segments[0] !== 'users' || segments[1] !== ownerGitHubId || segments.length < 3) {
    throw new TypeError('Record path is outside the authenticated user namespace.');
  }
  const namespace = segments[2];
  const allowed = namespace === 'profile.json' || ['workspaces', 'conversations', 'tasks', 'requests', 'events', 'artifacts'].includes(namespace);
  if (!allowed || !path.endsWith('.json')) throw new TypeError('Only approved JSON record paths are writable.');
  return segments.map(encodeURIComponent).join('/');
}

export function createGitHubDataStore(options: StoreOptions) {
  const token = String(options.token ?? '').trim();
  const ownerGitHubId = String(options.ownerGitHubId ?? '');
  if (!token) throw new TypeError('A short-lived GitHub user token is required.');
  if (!/^\d{1,20}$/.test(ownerGitHubId)) throw new TypeError('A numeric GitHub user ID is required.');
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request(endpoint: string, init: RequestInit = {}): Promise<any> {
    const response = await fetchImpl(API_ROOT + endpoint, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    if (!response.ok) {
      if (response.status === 404) throw new GitHubDataNotFoundError();
      if (response.status === 409 || response.status === 422) throw new GitHubDataConflictError();
      throw new GitHubDataApiError(response.status, endpoint);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  async function getHead(): Promise<{ sha: string; treeSha: string }> {
    const ref = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/ref/heads/' + MOSAIC_DATA_BRANCH);
    const sha = String(ref?.object?.sha ?? '');
    if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error('GitHub returned an invalid data branch head.');
    const commit = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/commits/' + sha);
    const treeSha = String(commit?.tree?.sha ?? '');
    if (!/^[a-f0-9]{40}$/i.test(treeSha)) throw new Error('GitHub returned an invalid data tree.');
    return { sha, treeSha };
  }

  async function readJson(path: string): Promise<JsonRecord> {
    const safePath = validateRecordPath(path, ownerGitHubId);
    const file = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/contents/' + safePath + '?ref=' + MOSAIC_DATA_BRANCH);
    if (file?.type !== 'file' || file?.encoding !== 'base64' || typeof file?.content !== 'string') {
      throw new Error('GitHub returned an unsupported private record representation.');
    }
    const value = JSON.parse(decodeBase64Utf8(file.content));
    assertSafeRecord(value, path);
    return value;
  }

  async function commitJsonBatch(input: { expectedHeadSha: string; writes: JsonWrite[]; message: string }) {
    const expectedHeadSha = String(input?.expectedHeadSha ?? '');
    if (!/^[a-f0-9]{40}$/i.test(expectedHeadSha)) throw new TypeError('A valid expected branch head SHA is required.');
    if (!Array.isArray(input?.writes) || input.writes.length < 1 || input.writes.length > MAX_BATCH_RECORDS) {
      throw new RangeError('A batch must contain 1–' + MAX_BATCH_RECORDS + ' records.');
    }
    if (typeof input.message !== 'string' || !input.message.trim() || input.message.length > 120) {
      throw new TypeError('A short commit message is required.');
    }
    const prepared = input.writes.map((write) => {
      const safePath = validateRecordPath(write.path, ownerGitHubId);
      assertSafeRecord(write.value, write.path);
      return { path: safePath, content: JSON.stringify(write.value) };
    });
    if (new Set(prepared.map((item) => item.path)).size !== prepared.length) {
      throw new TypeError('A batch cannot write the same path more than once.');
    }
    const totalBytes = prepared.reduce((sum, item) => sum + new TextEncoder().encode(item.content).byteLength, 0);
    if (totalBytes > MAX_BATCH_BYTES) throw new RangeError('Batch exceeds the ' + MAX_BATCH_BYTES + '-byte limit.');

    const head = await getHead();
    if (head.sha !== expectedHeadSha) throw new GitHubDataConflictError();

    const blobs = await Promise.all(prepared.map(async (item) => {
      const blob = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/blobs', {
        method: 'POST',
        body: JSON.stringify({ content: encodeBase64Utf8(item.content), encoding: 'base64' }),
      });
      const sha = String(blob?.sha ?? '');
      if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error('GitHub returned an invalid blob SHA.');
      return { path: item.path, mode: '100644', type: 'blob', sha };
    }));
    const tree = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: head.treeSha, tree: blobs }),
    });
    const treeSha = String(tree?.sha ?? '');
    if (!/^[a-f0-9]{40}$/i.test(treeSha)) throw new Error('GitHub returned an invalid tree SHA.');
    const commit = await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/commits', {
      method: 'POST',
      body: JSON.stringify({ message: input.message.trim(), tree: treeSha, parents: [head.sha] }),
    });
    const commitSha = String(commit?.sha ?? '');
    if (!/^[a-f0-9]{40}$/i.test(commitSha)) throw new Error('GitHub returned an invalid commit SHA.');
    await request('/repos/' + MOSAIC_DATA_REPOSITORY + '/git/refs/heads/' + MOSAIC_DATA_BRANCH, {
      method: 'PATCH', body: JSON.stringify({ sha: commitSha, force: false }),
    });
    return { commitSha, parentSha: head.sha, paths: prepared.map((item) => item.path) };
  }
  return Object.freeze({ readJson, commitJsonBatch, getHead });
}
