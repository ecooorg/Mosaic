import { createGitHubActionsClient } from './githubActions';
import { createGitHubDataStore, GitHubDataConflictError } from './githubData';

export type MosaicTaskType = 'chat.respond' | 'expert.respond' | 'architect.execute' | 'immogr.locality-search' | 'immogr.maintenance' | 'api.proxy';
export type MosaicTaskPayload = Record<string, unknown>;
type SubmissionOptions = {
  token: string;
  /** Optional. Without a broker the request envelope is committed to the private repository instead. */
  brokerUrl?: string;
  ownerGitHubId: string | number;
  fetchImpl?: typeof fetch;
};
type SubmitInput = {
  taskType: MosaicTaskType;
  payload: MosaicTaskPayload;
  revision?: number;
  taskId?: string;
  idempotencyKey?: string;
  expiresInMs?: number;
};

function randomId(): string {
  return globalThis.crypto.randomUUID().replace(/-/g, '');
}
async function sha256(bytes: Uint8Array): Promise<string> {
  const copy = Uint8Array.from(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer as ArrayBuffer);
  return 'sha256:' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Uploads private request bytes through the OAuth broker (the uploads.github.com
 * endpoint is intentionally never called from the browser), then dispatches
 * only opaque metadata to the private Actions worker.
 */
export function createGitHubTaskSubmissionClient(options: SubmissionOptions) {
  const token = String(options.token || '').trim();
  const ownerGitHubId = String(options.ownerGitHubId || '');
  const broker = options.brokerUrl ? new URL(options.brokerUrl) : null;
  if ((broker && broker.protocol !== 'https:') || !token || !/^[1-9][0-9]{0,19}$/.test(ownerGitHubId)) {
    throw new TypeError('A valid HTTPS broker (if configured), GitHub token and numeric user ID are required.');
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const actions = createGitHubActionsClient({ token, fetchImpl });
  const data = createGitHubDataStore({ token, ownerGitHubId, fetchImpl });

  async function submit(input: SubmitInput) {
    const now = Date.now();
    const taskId = input.taskId || randomId();
    const revision = input.revision ?? 0;
    const expiresInMs = input.expiresInMs ?? 30 * 60 * 1000;
    const idempotencyKey = input.idempotencyKey || randomId() + randomId();
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(taskId) || !Number.isSafeInteger(revision) || revision < 0 ||
        !Number.isSafeInteger(expiresInMs) || expiresInMs < 60_000 || expiresInMs > 60 * 60 * 1000 ||
        !/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) {
      throw new TypeError('Invalid task submission metadata.');
    }
    const envelope = {
      schemaVersion: 1,
      kind: 'mosaic.task.request',
      taskId,
      ownerGitHubId,
      revision,
      idempotencyKey,
      taskType: input.taskType,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + expiresInMs).toISOString(),
      payload: input.payload,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(envelope));
    if (bytes.byteLength < 1 || bytes.byteLength > 1024 * 1024) throw new RangeError('Task request exceeds the 1 MiB limit.');
    const requestSha256 = await sha256(bytes);
    let requestAssetId = 0;
    if (broker) {
      const upload = await fetchImpl(new URL('/task-request', broker).toString(), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: bytes,
      });
      if (!upload.ok) throw new Error('Private task request upload failed.');
      const stored = await upload.json() as Record<string, unknown>;
      if (stored.success !== true || stored.taskId !== taskId ||
          !Number.isSafeInteger(stored.requestAssetId) || Number(stored.requestAssetId) <= 0 ||
          stored.requestSha256 !== requestSha256) {
        throw new Error('Private task storage returned an invalid asset receipt.');
      }
      requestAssetId = Number(stored.requestAssetId);
    } else {
      // GitHub-only carrier: commit the exact envelope bytes (JSON.stringify is what the store writes, so the
      // checksum matches) to the private repository, retrying only on a head conflict.
      for (let attempt = 0; ; attempt++) {
        try {
          const head = await data.getHead();
          await data.commitJsonBatch({
            expectedHeadSha: head.sha,
            writes: [{ path: 'users/' + ownerGitHubId + '/requests/' + taskId + '.json', value: envelope }],
            message: 'Mosaic task request ' + taskId,
          });
          break;
        } catch (error) {
          if (!(error instanceof GitHubDataConflictError) || attempt >= 4) throw error;
        }
      }
    }
    await actions.dispatchTask({
      taskId,
      requestAssetId,
      requestSha256,
      expectedRevision: revision,
    });
    return Object.freeze({ taskId, requestAssetId, requestSha256, accepted: true as const });
  }

  return Object.freeze({ submit });
}
