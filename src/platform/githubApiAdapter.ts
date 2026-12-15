import { createGitHubPatAuth, GitHubPatAuthError, type GitHubPatSession } from './githubPatAuth';
import { createGitHubTaskRuntimeClient } from './githubTaskRuntime';

/**
 * GitHub-only backend for the real BiForge interface. The interface keeps calling `/api/...`; this adapter answers
 * the session routes locally (the "password" is a fine-grained GitHub token) and turns every other allowed call into
 * one private `api.proxy` task that the Actions worker runs against the real BiForge server code.
 */
type RuntimeClient = ReturnType<typeof createGitHubTaskRuntimeClient>;
type AdapterOptions = { storage?: Storage | null; fetchImpl?: typeof fetch; pollMs?: number; timeoutMs?: number; createRuntime?: (token: string, userId: string) => RuntimeClient };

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
  const pollMs = options.pollMs ?? 4000;
  const timeoutMs = options.timeoutMs ?? 25 * 60_000;
  const auth = createGitHubPatAuth({ fetchImpl: realFetch });
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  let token = '';
  let session: GitHubPatSession | null = null;
  let runtime: RuntimeClient | null = null;
  const makeRuntime = options.createRuntime ?? ((t: string, userId: string) => createGitHubTaskRuntimeClient({ token: t, ownerGitHubId: userId, fetchImpl: realFetch }));

  async function proxy(method: string, target: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    if (!runtime) return reply(401, { success: false, error: 'Sign in with your GitHub token first.', code: 'UNAUTHORIZED' });
    const started = Date.now();
    try {
      const receipt = await runtime.submit({ taskType: 'api.proxy', payload: { method, route: target, ...(method === 'POST' ? { bodyJson: JSON.stringify(body ?? {}) } : {}) } });
      for (;;) {
        await sleep(pollMs, signal);
        if (Date.now() - started > timeoutMs) return reply(504, { success: false, error: 'The request timed out in the GitHub worker.', code: 'TASK_TIMEOUT', retryable: true });
        let state: any = null;
        try { state = await runtime.getTask(receipt.taskId); } catch { state = null; }
        if (!state) continue;
        if (state.status === 'succeeded') {
          const result = await runtime.getResult(receipt.taskId);
          const data = (result.data || {}) as { status?: number; body?: unknown; retryAfter?: string | null; requestId?: string | null };
          const extra: Record<string, string> = {};
          if (data.retryAfter) extra['Retry-After'] = String(data.retryAfter);
          if (data.requestId) extra['x-request-id'] = String(data.requestId);
          return reply(Number.isInteger(data.status) ? Number(data.status) : 502, data.body ?? { success: false, error: 'Empty worker response.' }, extra);
        }
        if (TERMINAL.has(state.status)) {
          const code = String(state.errorCode || 'INTERNAL_ERROR');
          const retryable = code === 'TASK_TIMEOUT' || code === 'PROVIDER_RATE_LIMITED' || code === 'PROVIDER_UNAVAILABLE';
          return reply(code === 'PROVIDER_RATE_LIMITED' ? 429 : 503, { success: false, error: 'The GitHub worker could not complete this request (' + code + ').', code, retryable });
        }
      }
    } catch (error) {
      if ((error as any)?.name === 'AbortError') throw error;
      return reply(503, { success: false, error: 'The GitHub backend is temporarily unavailable.', code: 'GITHUB_BACKEND_UNAVAILABLE', retryable: true });
    }
  }

  async function handle(url: URL, init: RequestInit | undefined): Promise<Response | null> {
    const method = String(init?.method || 'GET').toUpperCase();
    const route = url.pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
    const first = route.split('/')[0];
    if (route === 'session') return reply(200, { success: true, authenticated: Boolean(session), required: true, projectModeEnabled: false });
    if (route === 'logout') { token = ''; session = null; runtime = null; return reply(200, { success: true }); }
    if (route === 'login') {
      let secret = '';
      let remember = '';
      try { const parsed = JSON.parse(String(init?.body || '{}')); secret = String(parsed.password || ''); remember = String(parsed.remember || ''); } catch { /* invalid body */ }
      const saved = secret.startsWith('github_pat_') ? null : (() => { try { return storage?.getItem(VAULT_KEY) ?? null; } catch { return null; } })();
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
