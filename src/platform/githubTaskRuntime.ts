import { createGitHubDataStore } from './githubData';
import { createGitHubActionsClient } from './githubActions';
import { createGitHubTaskSubmissionClient, type MosaicTaskPayload, type MosaicTaskType } from './githubTaskSubmission';

const API = 'https://api.github.com';
type RuntimeOptions = { token: string; ownerGitHubId: string | number; brokerUrl?: string; fetchImpl?: typeof fetch };

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const copy = bytes.slice(0);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return 'sha256:' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

type ResultShape = {
  schemaVersion: number; taskId: string; taskType: MosaicTaskType; createdAt: string; output: string;
  /** Structured result (ImmoGR locality search, API proxy). Present only for task types that produce it. */
  data?: unknown; externalSearchProvidersInvoked?: boolean;
  promptSource?: string; model?: string | null;
};
const safeIdForResult = (taskId: string) => {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(taskId)) throw new TypeError('Invalid task ID.');
  return taskId;
};

export function createGitHubTaskRuntimeClient(options: RuntimeOptions) {
  const token = String(options.token || '').trim();
  const ownerGitHubId = String(options.ownerGitHubId || '');
  if (!token || !/^[1-9][0-9]{0,19}$/.test(ownerGitHubId)) throw new TypeError('A short-lived GitHub token and numeric owner ID are required.');
  const fetchImpl = options.fetchImpl ?? fetch;
  const data = createGitHubDataStore({ token, ownerGitHubId, fetchImpl });
  const actions = createGitHubActionsClient({ token, fetchImpl });
  const submission = createGitHubTaskSubmissionClient({ token, ownerGitHubId, brokerUrl: options.brokerUrl, fetchImpl });

  function validateTaskId(taskId: string): string {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(taskId)) throw new TypeError('Invalid task ID.');
    return taskId;
  }
  async function getTask(taskId: string) {
    const safeId = validateTaskId(taskId);
    return data.readJson('users/' + ownerGitHubId + '/tasks/' + safeId + '.json');
  }
  async function getResult(taskId: string) {
    const state = await getTask(taskId);
    if (state.status !== 'succeeded' || !Number.isSafeInteger(state.resultAssetId) || typeof state.resultSha256 !== 'string') {
      throw new Error('Task result is not available yet.');
    }
    // Browsers cannot download Release assets (the storage host sends no CORS headers), so the worker also commits the
    // result next to the task state; read those exact bytes through the Contents API and verify the same checksum.
    try {
      const committed = await fetchImpl(API + '/repos/ecooorg/Mosaic-data/contents/users/' + ownerGitHubId + '/results/' + safeIdForResult(taskId) + '.json?ref=main', {
        headers: { Accept: 'application/vnd.github.raw+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28' },
      });
      if (committed.ok) {
        const committedBytes = await committed.arrayBuffer();
        if (await sha256(committedBytes) === state.resultSha256) {
          return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(committedBytes)) as ResultShape;
        }
      }
    } catch { /* fall back to the Release asset below */ }
    const response = await fetchImpl(API + '/repos/ecooorg/Mosaic-data/releases/assets/' + Number(state.resultAssetId), {
      headers: {
        Accept: 'application/octet-stream',
        Authorization: 'Bearer ' + token,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!response.ok) throw new Error('Private task result download failed.');
    const bytes = await response.arrayBuffer();
    if (await sha256(bytes) !== state.resultSha256) throw new Error('Private task result integrity check failed.');
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as ResultShape;
  }

  return Object.freeze({
    submit: (input: { taskType: MosaicTaskType; payload: MosaicTaskPayload; revision?: number; taskId?: string; idempotencyKey?: string }) => submission.submit(input),
    getTask,
    getResult,
    listRuns: (taskId: string) => actions.listTaskRuns(validateTaskId(taskId)),
    getRun: (runId: number) => actions.getTaskRun(runId),
    cancelRun: (runId: number) => actions.cancelTaskRun(runId),
  });
}
