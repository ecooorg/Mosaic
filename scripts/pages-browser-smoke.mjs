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
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const origin = 'http://127.0.0.1:' + address.port;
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
    const response = await fetch(url.replace(/\\/+$/, '') + '/health', { cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  }, apiBase);
  if (workerHealth.status !== 200 || !workerHealth.body?.bindings?.ai || !workerHealth.body?.bindings?.database || !workerHealth.body?.bindings?.objectStorage) {
    throw new Error('Live Cloudflare Worker health/CORS check failed: ' + JSON.stringify(workerHealth));
  }
  await page.getByRole('heading', { name: 'Sign in' }).waitFor({ state: 'visible', timeout: 10000 });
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
    let currentFetch = window.fetch.bind(window);
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      get: () => currentFetch,
      // The GitHub-only adapter installs itself during app boot. Wrap its fetch only after
      // it is created, so its internal native-fetch reference cannot recurse into this mock.
      set: (nextFetch) => {
        currentFetch = async (input, init) => {
          const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
          if (url.includes('/api/session')) {
            return new Response(JSON.stringify({ success: true, authenticated: true, required: false, projectModeEnabled: true }), {
              status: 200, headers: { 'Content-Type': 'application/json' },
            });
          }
          return nextFetch(input, init);
        };
      },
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

  await authenticatedPage.goto(origin + basePath + '/runtime', { waitUntil: 'networkidle', timeout: 20000 });
  const runtimeText = await authenticatedPage.locator('body').innerText();
  if (!runtimeText.includes('initial GitHub-only runtime preview')) throw new Error('The isolated /runtime preview route did not render.');

  if (errors.length || failedRequests.length) {
    throw new Error('Browser errors: ' + JSON.stringify({ errors, failedRequests }));
  }
  process.stdout.write('MOSAIC_UI_SMOKE ' + JSON.stringify({
    status: 'PASS',
    root: 'full Mosaic App',
    runtime: 'isolated preview',
    rootChildren: root.children,
    workspaceCards: 4,
    projectModeBackendGate: projectDisabled ? 'disabled' : 'enabled',
    cloudflareWorkerHealth: workerHealth.status,
    browserErrors: errors.length,
    failedRequests: failedRequests.length,
  }) + '\n');
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
