import { createGitHubPatAuth, GitHubPatAuthError, type GitHubPatSession } from './githubPatAuth';
import { createGitHubTaskRuntimeClient } from './githubTaskRuntime';

/**
 * GitHub-only backend for the real BiForge interface. The interface keeps calling `/api/...`; this adapter answers
 * the session routes locally (the "password" is a fine-grained GitHub token) and turns every other allowed call into
 * one private `api.proxy` task that the Actions worker runs against the real BiForge server code.
 */
type RuntimeClient = ReturnType<typeof createGitHubTaskRuntimeClient>;
type AdapterOptions = { storage?: Storage | null; tabStorage?: Storage | null; fetchImpl?: typeof fetch; pollMs?: number; timeoutMs?: number; createRuntime?: (token: string, userId: string) => RuntimeClient };

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const FORWARDED = new Set(['conversation', 'agent', 'neutralize', 'radar', 'understand', 'knowledge-map', 'expand', 'redteam-pair', 'redteam', 'premortem', 'experiment-draft', 'forecast-wording', 'synthesis', 'review', 'revise-document', 'immogr']);
const TERMINAL = new Set(['failed', 'cancelled', 'expired']);

function reply(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});


/** Password-protected token vault: PBKDF2 (SHA-256) derives an AES-GCM key; only the encrypted token is stored. */
const VAULT_KEY = 'mosaic_token_vault_v1';
const VAULT_ITERATIONS = 310_000;
const MIN_VAULT_PASSWORD = 10;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await globalThis.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return globalThis.crypto.subtle.deriveKey({ name: 'PBKDF2', salt: Uint8Array.from(salt), iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function sealToken(token: string, password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, VAULT_ITERATIONS);
  const ct = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token)));
  return JSON.stringify({ v: 1, i: VAULT_ITERATIONS, s: b64(salt), n: b64(iv), c: b64(ct) });
}
async function openToken(vault: string, password: string): Promise<string | null> {
  try {
    const v = JSON.parse(vault);
    const key = await deriveKey(password, unb64(v.s), Number(v.i));
    const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: Uint8Array.from(unb64(v.n)) }, key, Uint8Array.from(unb64(v.c)));
    return new TextDecoder().decode(plain);
  } catch { return null; }
}
function defaultStorage(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
function defaultTabStorage(): Storage | null {
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}
const TAB_TOKEN_KEY = 'mosaic_session_token_v1';
const LOG_KEY = 'mosaic_adapter_log_v1';
type LogEntry = { at: string; method: string; route: string; status: number; durationMs: number; taskId?: string; code?: string; note?: string; workerLogs?: string[] };
export function hasSavedToken(storage: Storage | null = defaultStorage()): boolean {
  try { return Boolean(storage?.getItem(VAULT_KEY)); } catch { return false; }
}
export function forgetSavedToken(storage: Storage | null = defaultStorage()): void {
  try { storage?.removeItem(VAULT_KEY); } catch { /* ignore */ }
}

export function isGitHubOnlyMode(): boolean {
  return String((import.meta as any).env?.VITE_GITHUB_ONLY_MODE || '') === 'true';
}

export function createGitHubApiAdapter(options: AdapterOptions = {}) {
  const realFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const pollMs = options.pollMs ?? 1500;
  const timeoutMs = options.timeoutMs ?? 25 * 60_000;
  const auth = createGitHubPatAuth({ fetchImpl: realFetch });
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const tabStorage = options.tabStorage === undefined ? defaultTabStorage() : options.tabStorage;
  const entries: LogEntry[] = (() => { try { return JSON.parse(storage?.getItem(LOG_KEY) || '[]'); } catch { return []; } })();
  function record(entry: LogEntry) {
    entries.push(entry);
    while (entries.length > 60) entries.shift();
    // Worker log lines are kept only for the newest entries so the stored log stays small.
    for (let i = 0; i < entries.length - 8; i++) delete entries[i].workerLogs;
    try { storage?.setItem(LOG_KEY, JSON.stringify(entries)); } catch { /* storage unavailable */ }
  }
  /** A page load (for example opening ImmoGR) starts a new script; the tab-scoped token restores the session. */
  async function restore(): Promise<void> {
    if (runtime) return;
    let saved = '';
    try { saved = tabStorage?.getItem(TAB_TOKEN_KEY) || ''; } catch { saved = ''; }
    if (!saved) return;
    try { session = await auth.signIn(saved); token = saved; runtime = makeRuntime(token, session.userId); }
    catch { try { tabStorage?.removeItem(TAB_TOKEN_KEY); } catch { /* ignore */ } }
  }
  let token = '';
  let session: GitHubPatSession | null = null;
  let runtime: RuntimeClient | null = null;
  const makeRuntime = options.createRuntime ?? ((t: string, userId: string) => createGitHubTaskRuntimeClient({ token: t, ownerGitHubId: userId, fetchImpl: realFetch }));

  async function proxy(method: string, target: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    await restore();
    if (!runtime) return reply(401, { success: false, error: 'Sign in with your GitHub token first.', code: 'UNAUTHORIZED' });
    const started = Date.now();
    let taskIdForLog = '';
    let phase: 'submit' | 'poll' | 'result' = 'submit';
    const done = (response: Response, extra: Partial<LogEntry> = {}) => { record({ at: new Date(started).toISOString(), method, route: target, status: response.status, durationMs: Date.now() - started, taskId: taskIdForLog || undefined, ...extra }); return response; };
    try {
      const receipt = await runtime.submit({ taskType: 'api.proxy', payload: { method, route: target, ...(method === 'POST' ? { bodyJson: JSON.stringify(body ?? {}) } : {}) } });
      taskIdForLog = receipt.taskId;
      phase = 'poll';
      let statusReadFailures = 0;
      for (;;) {
        await sleep(pollMs, signal);
        if (Date.now() - started > timeoutMs) return done(reply(504, { success: false, error: 'The request timed out in the GitHub worker.', code: 'TASK_TIMEOUT', retryable: true }), { code: 'TASK_TIMEOUT' });
        let state: any = null;
        try { state = await runtime.getTask(receipt.taskId); statusReadFailures = 0; }
        catch {
          statusReadFailures++;
          if (statusReadFailures >= 3) return done(reply(503, { success: false, error: 'The task status could not be read from the private backend.', code: 'GITHUB_TASK_STATUS_UNAVAILABLE', retryable: true }), { code: 'GITHUB_TASK_STATUS_UNAVAILABLE', note: 'status_read_failed' });
          continue;
        }
        if (!state) continue;
        if (state.status === 'succeeded') {
          phase = 'result';
          const result = await runtime.getResult(receipt.taskId);
          const data = (result.data || {}) as { status?: number; body?: unknown; retryAfter?: string | null; requestId?: string | null };
          const extra: Record<string, string> = {};
          if (data.retryAfter) extra['Retry-After'] = String(data.retryAfter);
          if (data.requestId) extra['x-request-id'] = String(data.requestId);
          const body: any = data.body ?? { success: false, error: 'Empty worker response.' };
          return done(reply(Number.isInteger(data.status) ? Number(data.status) : 502, body, extra), { code: body?.code, note: body?.error ? String(body.error).slice(0, 300) : undefined, workerLogs: Array.isArray((data as any).logs) ? (data as any).logs : undefined });
        }
        if (TERMINAL.has(state.status)) {
          const code = String(state.errorCode || 'INTERNAL_ERROR');
          const retryable = code === 'TASK_TIMEOUT' || code === 'PROVIDER_RATE_LIMITED' || code === 'PROVIDER_UNAVAILABLE';
          return done(reply(code === 'PROVIDER_RATE_LIMITED' ? 429 : 503, { success: false, error: 'The GitHub worker could not complete this request (' + code + ').', code, retryable }), { code });
        }
      }
    } catch (error) {
      if ((error as any)?.name === 'AbortError') throw error;
      const code = phase === 'result' ? 'GITHUB_RESULT_UNAVAILABLE' : phase === 'poll' ? 'GITHUB_TASK_STATUS_UNAVAILABLE' : 'GITHUB_TASK_SUBMISSION_UNAVAILABLE';
      const message = phase === 'result' ? 'The task completed, but its verified result could not be downloaded.' : phase === 'poll' ? 'The private backend task status could not be read.' : 'The private backend could not accept the task.';
      return done(reply(phase === 'result' ? 502 : 503, { success: false, error: message, code, retryable: true }), { code, note: phase + '_failed' });
    }
  }

  async function handle(url: URL, init: RequestInit | undefined): Promise<Response | null> {
    const method = String(init?.method || 'GET').toUpperCase();
    const route = url.pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
    const first = route.split('/')[0];
    if (route === 'session') await restore();
    if (route === 'session') return reply(200, { success: true, authenticated: Boolean(session), required: true, projectModeEnabled: false });
    if (route === 'logout') { token = ''; session = null; runtime = null; try { tabStorage?.removeItem(TAB_TOKEN_KEY); } catch { /* ignore */ } return reply(200, { success: true }); }
    if (route === 'login') {
      let secret = '';
      let remember = '';
      try { const parsed = JSON.parse(String(init?.body || '{}')); secret = String(parsed.password || ''); remember = String(parsed.remember || ''); } catch { /* invalid body */ }
      const isPastedGitHubPat = /^github_pat_[A-Za-z0-9_]{20,250}$/.test(secret.trim()) || /^ghp_[A-Za-z0-9]{20,250}$/.test(secret.trim());
      const saved = isPastedGitHubPat ? null : (() => { try { return storage?.getItem(VAULT_KEY) ?? null; } catch { return null; } })();
      if (saved) {
        const opened = await openToken(saved, secret);
        if (!opened) return reply(401, { success: false, error: 'Wrong password.', code: 'VAULT_PASSWORD' });
        secret = opened;
      }
      if (remember && remember.length < MIN_VAULT_PASSWORD) {
        return reply(400, { success: false, error: 'Use at least ' + MIN_VAULT_PASSWORD + ' characters for the password.', code: 'VAULT_PASSWORD_SHORT' });
      }
      try {
        session = await auth.signIn(secret);
        token = secret.trim();
        runtime = makeRuntime(token, session.userId);
        try { tabStorage?.setItem(TAB_TOKEN_KEY, token); } catch { /* ignore */ }
        if (remember && storage) { try { storage.setItem(VAULT_KEY, await sealToken(token, remember)); } catch { /* storage unavailable */ } }
        return reply(200, { success: true, authenticated: true, required: true });
      } catch (error) {
        session = null; token = ''; runtime = null;
        if (saved && error instanceof GitHubPatAuthError && error.code === 'TOKEN_REJECTED') {
          forgetSavedToken(storage);
          return reply(401, { success: false, error: 'The saved token expired. Paste a new token.', code: 'VAULT_TOKEN_EXPIRED' });
        }
        const message = error instanceof GitHubPatAuthError ? error.message : 'Sign-in failed.';
        return reply(401, { success: false, error: message, code: error instanceof GitHubPatAuthError ? error.code : 'UNAUTHORIZED' });
      }
    }
    if (route === 'diagnostics/all-logs' && method === 'GET') {
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      return new Response(JSON.stringify({ app: 'Mosaic GitHub-only', generatedAt: new Date().toISOString(), note: 'Browser-side request log with redacted server log lines of the newest requests.', entries }, null, 2), {
        status: 200, headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="mosaic-logs-' + stamp + '.json"' },
      });
    }
    if (route === 'diagnostics/client-render' && method === 'POST') return reply(200, { success: true });
    if (route === 'health') return reply(200, { success: true, status: 'ok', backend: 'github-actions' });
    if (!FORWARDED.has(first)) {
      return reply(503, { success: false, error: 'This feature is not available in the GitHub-only version yet.', code: 'GITHUB_ONLY_UNAVAILABLE' });
    }
    let body: unknown;
    if (method === 'POST') {
      try { body = JSON.parse(String(init?.body || '{}')); } catch { return reply(400, { success: false, error: 'Invalid request body.', code: 'BAD_REQUEST' }); }
    }
    return proxy(method, url.pathname + url.search, body, init?.signal ?? undefined);
  }

  return Object.freeze({
    handle,
    getLog: () => entries.slice(),
    /** Replacement for window.fetch: only same-origin `/api/` calls are intercepted. */
    fetch: async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      try {
        const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const url = new URL(raw, globalThis.location?.origin || 'http://localhost');
        const sameOrigin = !globalThis.location || url.origin === globalThis.location.origin;
        if (sameOrigin && url.pathname.startsWith('/api/')) {
          const handled = await handle(url, input instanceof Request && !init ? { method: input.method, body: await input.clone().text(), signal: input.signal } : init);
          if (handled) return handled;
        }
      } catch (error) { if ((error as any)?.name === 'AbortError') throw error; }
      return realFetch(input as any, init);
    },
  });
}

export function installGitHubApiAdapter(): void {
  const adapter = createGitHubApiAdapter();
  globalThis.fetch = adapter.fetch as typeof fetch;
}
