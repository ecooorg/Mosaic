export const MOSAIC_TASK_WORKFLOW = 'mosaic-task-worker.yml';
export const MOSAIC_TASK_REPOSITORY = 'ecooorg/Mosaic-data';
export const MOSAIC_TASK_BRANCH = 'main';
const API_ROOT = 'https://api.github.com';

export class GitHubActionsApiError extends Error {
  constructor(readonly status: number, readonly endpoint: string) {
    super('GitHub Actions request failed (HTTP ' + status + ').');
    this.name = 'GitHubActionsApiError';
  }
}
export class GitHubTaskNotFoundError extends Error {
  constructor() {
    super('No GitHub Actions run was found for this task.');
    this.name = 'GitHubTaskNotFoundError';
  }
}

type ClientOptions = { token: string; fetchImpl?: typeof fetch };
type DispatchInput = {
  taskId: string;
  requestAssetId: number;
  requestSha256: string;
  expectedRevision: number;
};

function validateDispatchInput(input: DispatchInput): void {
  if (!input || Object.keys(input).some((key) => !['taskId', 'requestAssetId', 'requestSha256', 'expectedRevision'].includes(key))) {
    throw new TypeError('Only opaque task and asset metadata may be dispatched; prompt/content fields are forbidden.');
  }
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(input.taskId)) throw new TypeError('Invalid task ID.');
  // 0 means the request is carried in Git at users/<owner>/requests/<taskId>.json (no OAuth broker).
  if (!Number.isSafeInteger(input.requestAssetId) || input.requestAssetId < 0) throw new TypeError('Invalid request asset ID.');
  if (!/^sha256:[a-f0-9]{64}$/i.test(input.requestSha256)) throw new TypeError('Invalid request asset SHA-256.');
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw new TypeError('Invalid expected task revision.');
}

export function createGitHubActionsClient(options: ClientOptions) {
  const token = String(options.token || '').trim();
  if (!token) throw new TypeError('A short-lived GitHub user token is required.');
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
    if (!response.ok) throw new GitHubActionsApiError(response.status, endpoint);
    if (response.status === 204) return null;
    return response.json();
  }

  async function dispatchTask(input: DispatchInput) {
    validateDispatchInput(input);
    await request('/repos/' + MOSAIC_TASK_REPOSITORY + '/actions/workflows/' + MOSAIC_TASK_WORKFLOW + '/dispatches', {
      method: 'POST',
      body: JSON.stringify({
        ref: MOSAIC_TASK_BRANCH,
        inputs: {
          task_id: input.taskId,
          request_asset_id: String(input.requestAssetId),
          request_sha256: input.requestSha256.toLowerCase(),
          expected_revision: String(input.expectedRevision),
        },
      }),
    });
    return { accepted: true as const, taskId: input.taskId };
  }

  async function listTaskRuns(taskId: string) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(taskId)) throw new TypeError('Invalid task ID.');
    const result = await request('/repos/' + MOSAIC_TASK_REPOSITORY + '/actions/workflows/' + MOSAIC_TASK_WORKFLOW + '/runs?event=workflow_dispatch&per_page=100');
    const title = 'Mosaic task ' + taskId;
    return (Array.isArray(result?.workflow_runs) ? result.workflow_runs : [])
      .filter((run: any) => run?.display_title === title)
      .map((run: any) => ({
        id: Number(run.id),
        runNumber: Number(run.run_number),
        status: String(run.status || ''),
        conclusion: run.conclusion == null ? null : String(run.conclusion),
        createdAt: String(run.created_at || ''),
        updatedAt: String(run.updated_at || ''),
        url: String(run.html_url || ''),
      }))
      .sort((a: any, b: any) => b.runNumber - a.runNumber);
  }

  async function getTaskRun(runId: number) {
    if (!Number.isSafeInteger(runId) || runId <= 0) throw new TypeError('Invalid workflow run ID.');
    const run = await request('/repos/' + MOSAIC_TASK_REPOSITORY + '/actions/runs/' + runId);
    return {
      id: Number(run.id),
      runNumber: Number(run.run_number),
      status: String(run.status || ''),
      conclusion: run.conclusion == null ? null : String(run.conclusion),
      createdAt: String(run.created_at || ''),
      updatedAt: String(run.updated_at || ''),
      url: String(run.html_url || ''),
    };
  }

  async function cancelTaskRun(runId: number) {
    if (!Number.isSafeInteger(runId) || runId <= 0) throw new TypeError('Invalid workflow run ID.');
    await request('/repos/' + MOSAIC_TASK_REPOSITORY + '/actions/runs/' + runId + '/cancel', { method: 'POST' });
    return { accepted: true as const, runId };
  }

  return Object.freeze({ dispatchTask, listTaskRuns, getTaskRun, cancelTaskRun });
}
