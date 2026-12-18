import { randomUUID } from 'node:crypto';
import { ARCHIVE_LOCALITY_IDS } from './archive-locality-config.ts';
import { runArchivePropertyProcessingCycle } from './archive-collector.ts';

const API = 'https://api.github.com';
const REPOSITORY = process.env.IMMOGR_GITHUB_REPOSITORY || 'ecooorg/Mosaic-data';
const TOKEN = process.env.IMMOGR_GITHUB_TOKEN || '';
const PROGRESS_PATH = 'data/immogr/archive/batch-processing-progress.json';
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export type ImmoGRBatchProgress = {
  schemaVersion: 1;
  runId: string;
  status: 'running' | 'completed' | 'failed';
  totalLocalities: number;
  completedLocalities: string[];
  currentLocality: string | null;
  results: Array<{ localityId: string; status: string; reason?: string; commitSha?: string; newCards?: number; totalCards?: number; processedLocalities?: string[] }>;
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  error?: string;
};

let active = false;
let activePromise: Promise<void> | null = null;

function headers(json = false): Record<string, string> {
  return { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ImmoGR-Batch-Processor/1.0', ...(json ? { 'Content-Type': 'application/json' } : {}) };
}
async function github(path: string, init?: RequestInit): Promise<Response> {
  if (!TOKEN) throw new Error('IMMOGR_GITHUB_TOKEN_NOT_CONFIGURED');
  const response = await fetch(API + '/repos/' + REPOSITORY + path, { ...init, headers: { ...headers(Boolean(init?.body)), ...(init?.headers || {}) }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error('GITHUB_' + response.status + ':' + body.slice(0, 300));
  }
  return response;
}
function decodeContent(value: string): string {
  return Buffer.from(value.replace(/\n/g, ''), 'base64').toString('utf8');
}
export async function readImmoGRBatchProgress(): Promise<ImmoGRBatchProgress | null> {
  try {
    const response = await github('/contents/' + PROGRESS_PATH + '?ref=main');
    const file: any = await response.json();
    const parsed = JSON.parse(decodeContent(String(file.content || '')));
    if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.completedLocalities) || !Array.isArray(parsed.results)) return null;
    return parsed as ImmoGRBatchProgress;
  } catch (error) {
    if (String((error as Error)?.message || error).startsWith('GITHUB_404:')) return null;
    throw error;
  }
}
async function persistProgress(progress: ImmoGRBatchProgress): Promise<void> {
  progress.updatedAt = new Date().toISOString();
  const encoded = Buffer.from(JSON.stringify(progress, null, 2) + '\n', 'utf8').toString('base64');
  for (let attempt = 0; attempt < 5; attempt++) {
    const currentResponse = await fetch(API + '/repos/' + REPOSITORY + '/contents/' + PROGRESS_PATH + '?ref=main', { headers: headers(), signal: AbortSignal.timeout(20000) });
    let sha: string | undefined;
    if (currentResponse.ok) sha = String((await currentResponse.json() as any).sha || '');
    else if (currentResponse.status !== 404) throw new Error('GITHUB_PROGRESS_READ_' + currentResponse.status);
    const response = await fetch(API + '/repos/' + REPOSITORY + '/contents/' + PROGRESS_PATH, {
      method: 'PUT', headers: headers(true), signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ message: 'ImmoGR: checkpoint 45-locality batch processing [skip render]', content: encoded, branch: 'main', ...(sha ? { sha } : {}) })
    });
    if (response.ok) return;
    if (![409, 422].includes(response.status) || attempt === 4) throw new Error('GITHUB_PROGRESS_WRITE_' + response.status + ':' + (await response.text()).slice(0, 250));
    await sleep(1200 * (attempt + 1));
  }
}
async function execute(progress: ImmoGRBatchProgress): Promise<void> {
  active = true;
  try {
    const ids = [...ARCHIVE_LOCALITY_IDS];
    if (ids.length !== 45 || new Set(ids).size !== 45) throw new Error('EXPECTED_EXACTLY_45_UNIQUE_ARCHIVE_LOCALITIES');
    const unknownCompleted = progress.completedLocalities.filter(id => !ids.includes(id));
    if (unknownCompleted.length) throw new Error('BATCH_PROGRESS_HAS_UNKNOWN_LOCALITIES');
    progress.status = 'running';
    progress.error = undefined;
    await persistProgress(progress);
    for (const localityId of ids) {
      if (progress.completedLocalities.includes(localityId)) continue;
      progress.currentLocality = localityId;
      await persistProgress(progress);
      let result: Record<string, any> | null = null;
      for (let retry = 0; retry < 12; retry++) {
        result = await runArchivePropertyProcessingCycle(localityId);
        if (result.status === 'skipped') { await sleep(45000); continue; }
        if (result.status === 'rate_limited') {
          const retryAt = Date.parse(String(result.retryAt || ''));
          await sleep(Math.min(10 * 60_000, Math.max(5000, Number.isFinite(retryAt) ? retryAt - Date.now() + 1000 : 60_000)));
          continue;
        }
        break;
      }
      if (!result || result.status === 'skipped' || result.status === 'rate_limited') throw new Error('PROCESSOR_BUSY_OR_RATE_LIMITED:' + localityId);
      if (result.status === 'blocked' || result.status === 'error') throw new Error(String(result.reason || 'PROCESSOR_FAILED') + ':' + localityId);
      const summary = (result.byLocality as Record<string, any> | undefined)?.[localityId] || {};
      progress.results = progress.results.filter(row => row.localityId !== localityId);
      progress.results.push({
        localityId, status: String(result.status), reason: result.reason ? String(result.reason) : undefined,
        commitSha: result.commitSha ? String(result.commitSha) : undefined,
        newCards: Number(summary.newCards || 0), totalCards: Number(summary.totalCards || 0),
        processedLocalities: Array.isArray(result.processedLocalities) ? result.processedLocalities.map(String) : [localityId]
      });
      progress.completedLocalities = [...progress.completedLocalities.filter(id => id !== localityId), localityId];
      progress.currentLocality = null;
      await persistProgress(progress);
      console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-batch', event: 'locality_checkpoint_saved', runId: progress.runId, localityId, completed: progress.completedLocalities.length, total: 45, status: result.status, commitSha: result.commitSha || null, newCards: summary.newCards || 0, totalCards: summary.totalCards || 0 }));
    }
    progress.status = 'completed';
    progress.currentLocality = null;
    progress.finishedAt = new Date().toISOString();
    await persistProgress(progress);
    console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-batch', event: 'batch_completed', runId: progress.runId, completed: progress.completedLocalities.length, total: 45, newCards: progress.results.reduce((sum, row) => sum + Number(row.newCards || 0), 0) }));
  } catch (error) {
    progress.status = 'failed';
    progress.error = String((error as Error)?.message || error).slice(0, 400);
    progress.currentLocality = null;
    await persistProgress(progress).catch(saveError => console.error('[ImmoGRBatch] progress checkpoint failed', String((saveError as Error)?.message || saveError).slice(0, 200)));
    console.error('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-batch', event: 'batch_failed', runId: progress.runId, completed: progress.completedLocalities.length, error: progress.error }));
  } finally {
    active = false;
    activePromise = null;
  }
}

export async function startOrResumeImmoGRBatch(options: { restartCompleted?: boolean } = {}): Promise<{ started: boolean; progress: ImmoGRBatchProgress }> {
  if (active && activePromise) {
    const progress = await readImmoGRBatchProgress();
    if (!progress) throw new Error('BATCH_PROGRESS_UNAVAILABLE');
    return { started: false, progress };
  }
  let progress = await readImmoGRBatchProgress();
  if (progress?.status === 'completed' && progress.completedLocalities.length === 45 && !options.restartCompleted) return { started: false, progress };
  if (progress?.status === 'completed' && progress.completedLocalities.length === 45) {
    progress = { ...progress, runId: randomUUID(), status: 'running', completedLocalities: [], currentLocality: null, results: [], startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), finishedAt: undefined, error: undefined };
  } else if (!progress || progress.status !== 'running') {
    progress = { schemaVersion: 1, runId: randomUUID(), status: 'running', totalLocalities: 45, completedLocalities: progress?.completedLocalities || [], currentLocality: null, results: progress?.results || [], startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  }
  if (progress.completedLocalities.length === 45) {
    progress.status = 'completed';
    progress.finishedAt = new Date().toISOString();
    await persistProgress(progress);
    return { started: false, progress };
  }
  if (active) return { started: false, progress };
  active = true;
  activePromise = execute(progress);
  return { started: true, progress };
}
