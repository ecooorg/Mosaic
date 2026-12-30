#!/usr/bin/env node
/**
 * What a signed-in user sees: opens every agent screen of the built site at desktop and phone width,
 * with a mocked backend and synthetic data only, and fails on a missing top-bar control, unreadable
 * text, sideways scrolling or a page error. Screenshots go to SCREENS_DIR (default artifacts/screens).
 */
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dist = path.resolve('dist');
const out = path.resolve(process.env.SCREENS_DIR || 'artifacts/screens');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const relative = path.normalize(decodeURIComponent(new URL(req.url, 'http://local').pathname).replace(/^\/Mosaic/, '')).replace(/^\/+/, '');
  let file = path.join(dist, relative === '.' || !relative ? 'index.html' : relative);
  let body;
  try { body = await readFile(file); } catch { file = path.join(dist, 'index.html'); body = await readFile(file); }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  res.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/Mosaic/`;

const card = {
  id: 'chur:test-1', localityId: 'chur', title: 'Teststrasse 1', url: 'https://example.test/1', host: 'example.test', sourceId: 'test', excerpt: 'Synthetic card.',
  address: 'Teststrasse 1, 7000 Chur', rooms: 3.5, priceText: "CHF 1'140 / month gross", description: 'Synthetic description.', status: 'needs_review',
  contacts: [{ type: 'website', value: 'https://example.test', note: 'Public agency contact' }],
  // Found today: the registry opens with the last week (D-IMMOGR-066).
  evidence: [{ url: 'https://example.test/1', title: 'Test source', quote: 'Requires confirmation', retrievedAt: new Date().toISOString() }], rentalEpisodes: [], roles: [],
};
// A candidate is another advertisement than the registry card, still waiting for its page to be loaded (D-IMMOGR-063, D-IMMOGR-093).
const candidate = { ...card, id: 'chur:test-2', url: 'https://example.test/2', rooms: 2.5, discoveryRecord: { id: 'chur:test-2' }, evidence: [{ url: 'https://example.test/2', title: 'Test source', quote: 'Requires confirmation' }] };
const project = { id: 'p1', name: 'Synthetic project', status: 'active', state: { goal: 'Synthetic goal', passport: { status: 'confirmed', projectType: 'software project', goal: 'Synthetic goal', users: 'Owner', inputsOutputs: 'None', constraints: 'None', securityData: 'None', successCriteria: 'Reviewed', budget: { calls: 40, tokens: 200000, executorRuns: 8 }, executor: 'model_patch', humanLevel: 'supervised' } }, state_version: 1, updated_at: '2026-12-17T00:00:00Z' };
function api(pathname) {
  if (pathname === '/api/session') return { success: true, authenticated: true, required: true, projectModeEnabled: true, capabilities: { analysis: true, plans: true, programZip: true, manualDelivery: { githubRead: true }, githubWrite: true } };
  if (pathname === '/api/projects') return { success: true, data: [project] };
  if (pathname === '/api/projects/p1') return { success: true, data: project };
  if (/^\/api\/projects\/p1\/code$/.test(pathname)) return { success: true, data: [] };
  if (/^\/api\/projects\/p1\/(plans|approvals|tasks|settings|artifacts|ledger|decisions)/.test(pathname)) return { success: true, data: [] };
  if (pathname === '/api/immogr/candidates') return { success: true, candidates: [candidate], count: 1, source: 'synthetic-screen-check' };
  if (pathname.startsWith('/api/immogr/search-all')) return { success: true, mode: 'local', localityId: 'all', localityName: 'All', summary: {}, cards: [card], documentMatches: [], coverage: [], completeness: {}, disclaimer: '', page: { nextOffset: null, totalBytes: 1 } };
  return { success: true, data: [] };
}

const SCREENS = [
  { name: 'start', route: '', bar: [] },
  { name: 'simple', route: '', mode: 'Simple', bar: ['Drive', 'History', 'More'] },
  { name: 'expert', route: '', mode: 'Expert', bar: ['Drive', 'History', 'More'] },
  { name: 'project', route: 'project', bar: ['New', 'Drive', 'History', 'More'] },
  { name: 'project-open', route: 'project', bar: ['More'], click: ['button:has-text("Advanced")', '.project-list-panel li button', 'button:text-is("Advanced")', 'button:has-text("Code package")'], text: ['Synthetic project'] },
  { name: 'immogr', route: 'immogr', bar: ['New', 'History', 'More'], text: ['Settings', 'Locality index', 'Teststrasse 1'] },
  { name: 'immogr-candidates', route: 'immogr', bar: ['More'], click: '[data-testid="immogr-candidates-catalog"]', text: ['Candidates', 'Teststrasse 1'] },
  { name: 'immogr-back', route: 'immogr', bar: ['More'], click: ['[data-testid="immogr-candidates-catalog"]', '[data-testid="immogr-back-to-registry"]'], text: ['Locality index', 'Teststrasse 1'] },
  { name: 'immogr-settings', route: 'immogr', bar: ['More'], click: '[data-testid="immogr-filter-settings"]' },
  { name: 'immogr-localities', route: 'immogr', bar: ['More'], click: ['[data-testid="immogr-filter-settings"]', '[data-testid="immogr-locality-picker"] summary'] },
  { name: 'immogr-details', route: 'immogr', bar: ['More'], click: '[data-testid="immogr-additional-details"] summary', text: ['Teststrasse 1'] },
  { name: 'immogr-menu', route: 'immogr', bar: ['More'], click: 'header.header .hdr-more-btn', text: ['All Logs', 'User guide'] },
  { name: 'project-menu', route: 'project', bar: ['More'], click: 'header.header .hdr-more-btn', text: ['User guide'] },
];
const SIZES = [['desktop', 1280, 900], ['phone', 390, 844]];

/** Text whose colour is too close to the background behind it (WCAG ratio under 3). */
function unreadableText() {
  const parse = (value) => { const m = value.match(/[\d.]+/g); return m ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] } : null; };
  const light = ({ r, g, b }) => [r, g, b].map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (element) => {
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      const colour = parse(style.backgroundColor);
      if (colour && colour.a > 0.5) return colour;
    }
    return { r: 255, g: 255, b: 255 };
  };
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim();
    const element = node.parentElement;
    if (!text || !element || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || element.closest('[disabled]')) continue;
    const fg = parse(getComputedStyle(element).color), bg = background(element);
    if (!fg || !bg || fg.a < 0.5) continue;
    const [a, b] = [light(fg), light(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 3) found.push(`${text.slice(0, 40)} (${ratio.toFixed(1)})`);
  }
  return found;
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const failures = [];
for (const [size, width, height] of SIZES) {
  for (const screen of SCREENS) {
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
    await context.addInitScript((mode) => {
      sessionStorage.setItem('mosaic_cloudflare_session_v1', 'synthetic-screen-check');
      if (mode) sessionStorage.setItem('biforge-start-mode', mode);
    }, screen.mode || '');
    // Nothing leaves the machine: the backend is mocked and other hosts are answered empty.
    await context.route((url) => url.hostname !== '127.0.0.1', (route) => {
      const url = new URL(route.request().url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (url.hostname.endsWith('workers.dev')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(api(url.pathname)) });
      return route.fulfill({ status: 200, headers: cors, contentType: url.hostname.includes('fonts') ? 'text/css' : 'application/javascript', body: '' });
    });
    const page = await context.newPage();
    const where = `${screen.name}/${size}`;
    page.on('pageerror', (error) => failures.push(`${where}: page error: ${error.message.slice(0, 160)}`));
    await page.goto(base + screen.route);
    await page.waitForTimeout(1500);
    for (const target of [screen.click].flat().filter(Boolean)) { await page.locator(target).first().click(); await page.waitForTimeout(600); }
    await page.screenshot({ path: path.join(out, `${screen.name}-${size}.png`) });
    for (const label of screen.bar) {
      const control = page.locator('header.header button').filter({ hasText: label }).or(page.locator(`header.header button[aria-label^="${label}"]`)).first();
      if (!(await control.isVisible().catch(() => false))) failures.push(`${where}: top bar has no visible "${label}"`);
    }
    if (screen.bar.length && !(await page.getByTestId('mode-menu-button').isVisible())) failures.push(`${where}: no agent switcher`);
    const body = await page.locator('body').innerText();
    for (const expected of screen.text || []) if (!body.includes(expected)) failures.push(`${where}: missing text "${expected}"`);
    if (/[\u0400-\u04FF]/.test(body)) failures.push(`${where}: unexpected non-English text is shown`);
    for (const item of await page.evaluate(unreadableText)) failures.push(`${where}: unreadable text: ${item}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 2) failures.push(`${where}: page scrolls sideways by ${overflow}px`);
    await context.close();
  }
}
await browser.close();
server.close();
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log(`Screens check passed: ${SCREENS.length} screens at ${SIZES.length} widths.`);
