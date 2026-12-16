import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dist = path.resolve(process.cwd(), 'dist');
const basePath = '/Mosaic';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
    if (pathname !== basePath && !pathname.startsWith(basePath + '/')) {
      res.writeHead(404).end('Not found');
      return;
    }
    const relative = pathname.slice(basePath.length).replace(/^\/+/, '');
    let file = path.resolve(dist, relative || 'index.html');
    if (!file.startsWith(dist + path.sep) && file !== path.join(dist, 'index.html')) {
      res.writeHead(400).end('Bad path');
      return;
    }
    let body;
    try {
      body = await readFile(file);
    } catch {
      // GitHub Pages SPA fallback: application routes resolve to the compiled index.
      if (path.extname(file)) {
        res.writeHead(404).end('Not found');
        return;
      }
      file = path.join(dist, 'index.html');
      body = await readFile(file);
    }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(500).end('Smoke server error');
  }
});

const browser = await chromium.launch({ headless: true });
const errors = [];
const failedRequests = [];
try {
  // Use the exact localhost origin allowed by the staging Worker CORS policy.
  const smokePort = Number(process.env.MOSAIC_SMOKE_PORT || 5173);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(smokePort, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:' + smokePort;
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(String(error.message || error).slice(0, 300)));
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(origin)) failedRequests.push({ url: request.url().replace(origin, ''), error: request.failure()?.errorText || 'request_failed' });
  });
  page.on('response', (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) failedRequests.push({ url: response.url().replace(origin, ''), status: response.status() });
  });

  await page.goto(origin + basePath + '/', { waitUntil: 'networkidle', timeout: 20000 });
  const apiBase = process.env.VITE_CLOUDFLARE_API_URL || 'https://mosaic-api-staging.ecooorg.workers.dev';
  const workerHealth = await page.evaluate(async (url) => {
    const response = await fetch(url.replace(/\/+$/, '') + '/health', { cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  }, apiBase);
  if (workerHealth.status !== 200 || !workerHealth.body?.bindings?.ai || !workerHealth.body?.bindings?.database || !workerHealth.body?.bindings?.objectStorage) {
    throw new Error('Live Cloudflare Worker health/CORS check failed: ' + JSON.stringify(workerHealth));
  }

  // Real browser -> staging Worker -> Workers AI request. This intentionally uses
  // the public guest path so the smoke covers CORS, rate limiting, routing and inference.
  const liveChat = await page.evaluate(async (url) => {
      const response = await fetch(url.replace(/\/+$/, '') + '/api/agent/conversational', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
      body: JSON.stringify({
        productMode: 'simple',
        brief: { decision: 'Reply with a short greeting and identify yourself as Mosaic.' },
        history: [],
      }),
      signal: AbortSignal.timeout(60000),
      cache: 'no-store',
    });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, reply: body?.data?.reply, error: body?.error || body?.message || null, model: body?.meta?.model || null, searchStatus: body?.meta?.searchStatus || null };
  }, apiBase);
  if (liveChat.status !== 200 || typeof liveChat.reply !== 'string' || liveChat.reply.trim().length < 8 || liveChat.searchStatus !== 'skipped') {
    throw new Error('Live browser-to-Worker AI chat failed: ' + JSON.stringify({ status: liveChat.status, error: liveChat.error, model: liveChat.model, replyLength: liveChat.reply?.length || 0 }));
  }

  // One-shot real Tavily integration smoke, opt-in via a commit marker. It logs
  // only request/source metadata, never the prompt, model reply or API secret.
  const liveSearch = process.env.MOSAIC_LIVE_SEARCH_SMOKE === '1'
    ? await page.evaluate(async (url) => {
      const response = await fetch(url.replace(/\/+$/, '') + '/api/agent/conversational', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
        body: JSON.stringify({
          productMode: 'simple',
          brief: { decision: 'Search the web for the latest AI news published today. Give direct article links and publication dates when available.' },
          history: [],
        }),
        signal: AbortSignal.timeout(60000),
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      return {
        status: response.status,
        requestId: body?.meta?.requestId || response.headers.get('x-request-id') || null,
        searchStatus: body?.meta?.searchStatus || null,
        searchProvider: body?.meta?.searchProvider || null,
        searchDurationMs: body?.meta?.searchDurationMs || 0,
        sources: Array.isArray(body?.meta?.searchSources) ? body.meta.searchSources : [],
        replyLength: typeof body?.data?.reply === 'string' ? body.data.reply.length : 0,
      };
    }, apiBase)
    : null;
  if (process.env.MOSAIC_LIVE_SEARCH_SMOKE === '1' && (
    liveSearch.status !== 200 || liveSearch.searchStatus !== 'used' ||
    liveSearch.searchProvider !== 'tavily' || liveSearch.sources.length === 0
  )) {
    throw new Error('Live Tavily search smoke failed: ' + JSON.stringify({
      status: liveSearch.status, searchStatus: liveSearch.searchStatus,
      provider: liveSearch.searchProvider, sourceCount: liveSearch.sources.length,
      requestId: liveSearch.requestId,
    }));
  }
  // One-shot live ImmoGR collector smoke. It searches one locality and logs only aggregate counts.
  const liveImmoGR = process.env.MOSAIC_IMMOGR_DISCOVERY_SMOKE === '1'
    ? await page.evaluate(async (url) => {
      const response = await fetch(url.replace(/\\/+$/, '') + '/api/immogr/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
        body: JSON.stringify({ localityId: 'chur' }),
        signal: AbortSignal.timeout(60000),
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      const result = body?.data || {};
      return {
        status: response.status,
        runId: result.runId || null,
        runStatus: result.status || null,
        localityCount: Array.isArray(result.localities) ? result.localities.length : 0,
        queryCount: Number(result.queries || 0),
        resultCount: Number(result.resultsCount || 0),
        newLeads: Number(result.newLeads || 0),
        totalLeads: Number(result.totalLeads || 0),
        errorCode: result.error || body?.code || null,
      };
    }, apiBase)
    : null;
  if (process.env.MOSAIC_IMMOGR_DISCOVERY_SMOKE === '1' && (
    liveImmoGR.status !== 200 || !liveImmoGR.runId ||
    !['completed', 'partial'].includes(liveImmoGR.runStatus) ||
    liveImmoGR.localityCount !== 1 || liveImmoGR.queryCount !== 1
  )) {
    throw new Error('Live ImmoGR discovery smoke failed: ' + JSON.stringify(liveImmoGR));
  }
  await page.getByRole('heading', { name: 'Welcome to Mosaic' }).waitFor({ state: 'visible', timeout: 10000 });
  const root = await page.locator('#root').evaluate((element) => ({ children: element.childElementCount, text: element.innerText.slice(0, 500) }));
  if (root.children < 1 || !root.text.includes('Sign in')) throw new Error('Mosaic root did not render the main application sign-in screen.');
  if (root.text.includes('initial GitHub-only runtime preview')) throw new Error('The Pages root incorrectly rendered the limited runtime preview.');

  // Simulate an authenticated session before app code runs; this bypasses the external GitHub auth broker.
  const authenticatedContext = await browser.newContext({ serviceWorkers: 'block' });
  const authenticatedPage = await authenticatedContext.newPage();
  authenticatedPage.on('pageerror', (error) => errors.push(String(error.message || error).slice(0, 300)));
  authenticatedPage.on('requestfailed', (request) => {
    if (request.url().startsWith(origin)) failedRequests.push({ url: request.url().replace(origin, ''), error: request.failure()?.errorText || 'request_failed' });
  });
  authenticatedPage.on('response', (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) failedRequests.push({ url: response.url().replace(origin, ''), status: response.status() });
  });
  await authenticatedPage.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    const sessionResponse = () => new Response(JSON.stringify({ success: true, authenticated: true, required: false, projectModeEnabled: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
    sessionStorage.setItem('mosaic_cloudflare_session_v1', 'smoke-test-session');
    let currentFetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/api/session')) return sessionResponse();
      return nativeFetch(input, init);
    };
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      get: () => currentFetch,
      set: (nextFetch) => { currentFetch = nextFetch; },
    });
  });
  await authenticatedPage.goto(origin + basePath + '/', { waitUntil: 'networkidle', timeout: 20000 });
  const workspaceIds = ['start-mode-simple', 'start-mode-expert', 'start-mode-project', 'start-immogr'];
  await authenticatedPage.waitForTimeout(250);
  const firstWorkspaceVisible = await authenticatedPage.getByTestId('start-mode-simple').isVisible().catch(() => false);
  if (!firstWorkspaceVisible) throw new Error('Authenticated workspace did not render: ' + JSON.stringify({ body: (await authenticatedPage.locator('body').innerText()).slice(0, 900) }));
  for (const id of workspaceIds.slice(1)) await authenticatedPage.getByTestId(id).waitFor({ state: 'visible', timeout: 10000 });
  const projectDisabled = await authenticatedPage.getByTestId('start-mode-project').isDisabled();
  if (projectDisabled) throw new Error('Project Mode remained disabled despite the Cloudflare D1 backend capability.');

  // /runtime is a separate migration preview; it is not the production Pages entrypoint and must not block its release.

  if (errors.length || failedRequests.length) {
    throw new Error('Browser errors: ' + JSON.stringify({ errors, failedRequests }));
  }
  process.stdout.write('MOSAIC_UI_SMOKE ' + JSON.stringify({
    status: 'PASS',
    root: 'full Mosaic App',
    runtime: 'separate migration preview; not release-gated',
    rootChildren: root.children,
    workspaceCards: 4,
    projectModeBackendGate: projectDisabled ? 'disabled' : 'enabled',
    cloudflareWorkerHealth: workerHealth.status,
    liveBrowserToWorkerChat: 'PASS',
    liveChatModel: liveChat.model,
    workerSearchContract: liveChat.searchStatus,
    ...(liveSearch ? {
      liveWebSearchSmoke: 'PASS',
      liveSearchRequestId: liveSearch.requestId,
      liveSearchProvider: liveSearch.searchProvider,
      liveSearchDurationMs: liveSearch.searchDurationMs,
      liveSearchSourceCount: liveSearch.sources.length,
      liveSearchDatedSourceCount: liveSearch.sources.filter(source => source.publishedDate).length,
    } : {}),
    browserErrors: errors.length,
    failedRequests: failedRequests.length,
  }) + '\n');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
