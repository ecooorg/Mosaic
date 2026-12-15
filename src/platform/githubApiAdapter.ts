import { createGitHubPatAuth, GitHubPatAuthError, type GitHubPatSession } from './githubPatAuth';
import { createGitHubTaskRuntimeClient } from './githubTaskRuntime';

/**
 * GitHub-only backend for the real BiForge interface. The interface keeps calling `/api/...`; this adapter answers
 * the session routes locally (the "password" is a fine-grained GitHub token) and turns every other allowed call into
 * one private `api.proxy` task that the Actions worker runs against the real BiForge server code.
 */
type RuntimeClient = ReturnType<typeof createGitHubTaskRuntimeClient>;
type AdapterOptions = { fetchImpl?: typeof fetch; pollMs?: number; timeoutMs?: number; createRuntime?: (token: string, userId: string) => RuntimeClient };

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

export function isGitHubOnlyMode(): boolean {
  return String((import.meta as any).env?.VITE_GITHUB_ONLY_MODE || '') === 'true';
}

export function createGitHubApiAdapter(options: AdapterOptions = {}) {
  const realFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const pollMs = options.pollMs ?? 4000;
  const timeoutMs = options.timeoutMs ?? 25 * 60_000;
  const auth = createGitHubPatAuth({ fetchImpl: realFetch });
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
      try { secret = String(JSON.parse(String(init?.body || '{}')).password || ''); } catch { /* invalid body */ }
      try {
        session = await auth.signIn(secret);
        token = secret.trim();
        runtime = makeRuntime(token, session.userId);
        return reply(200, { success: true, authenticated: true, required: true });
      } catch (error) {
        session = null; token = ''; runtime = null;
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
