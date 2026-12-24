#!/usr/bin/env node
/**
 * Builds each program of config/builder-comparison.json with the staged builder and with the single-pass build,
 * then opens both in an isolated, network-denied browser. Runs only inside the Product Lab workflow.
 * One build per program and way: a sample, not a reliability measurement.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { chromium } from 'playwright';
import { productLabAuthorizationHeader } from './product-lab-auth.mjs';
import { CHECKS, runChecks } from './builder-comparison-checks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/builder-comparison.json'), 'utf8'));
const BASE = String(process.env.PRODUCT_LAB_BASE_URL || '').replace(/\/+$/, '');
const OUT = path.join(ROOT, 'artifacts/builder-comparison');
const WAYS = ['staged', 'single_pass'];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function api(route, body) {
  const response = await fetch(BASE + route, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(180000),
    headers: { authorization: await productLabAuthorizationHeader(), 'content-type': 'application/json' },
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`http_${response.status}_${json?.code || 'unknown'}`);
  return json?.data ?? json;
}

async function build(program, way) {
  const goal = `${CONFIG.common}\n\n${program.goal}`;
  const project = await api('/api/projects', { name: `compare-${program.id}-${way}-${Date.now()}`, state: { passport: {
    status: 'confirmed', projectType: 'web_app', goal, users: 'A single person', inputsOutputs: 'Form input, on-page output',
    constraints: 'No external services', securityData: 'Test data only', successCriteria: program.goal.slice(0, 500),
    budget: { calls: 30, tokens: 120000, executorRuns: 0 }, executor: 'manual', humanLevel: 'supervised' } } });
  const route = `/api/projects/${encodeURIComponent(project.id)}/code/build`;
  const started = Date.now();
  const { jobId } = await api(route, { goal, ...(way === 'single_pass' ? { builder: way } : {}) });
  let job;
  while (Date.now() - started < 13 * 60 * 1000) {
    await sleep(5000);
    job = await api(`${route}/${encodeURIComponent(jobId)}`);
    if (['done', 'failed', 'cancelled'].includes(job.status)) break;
  }
  return { jobId, job, seconds: Math.round((Date.now() - started) / 1000) };
}

async function unpack(job, dir) {
  const url = new URL(job.downloadUrl, BASE);
  if (url.origin !== new URL(BASE).origin) throw new Error('artifact_origin_mismatch');
  const response = await fetch(url, { headers: { authorization: await productLabAuthorizationHeader() } });
  if (!response.ok) throw new Error(`artifact_http_${response.status}`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('artifact_too_large');
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const files = new Map();
  for (const entry of Object.values(zip.files).filter(file => !file.dir)) files.set(entry.name, await entry.async('nodebuffer'));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'artifact.zip'), Buffer.from(bytes));
  return files;
}

// The archive is served from memory, so no generated path ever reaches the file system.
async function openAndCheck(browser, files, programId) {
  const index = [...files.keys()].filter(name => /(^|\/)index\.html$/i.test(name)).sort((a, b) => a.length - b.length)[0];
  if (!index) throw new Error('index_html_missing');
  const base = index.slice(0, index.length - 'index.html'.length);
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const name = base + (decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!files.has(name)) { res.writeHead(req.url === '/favicon.ico' ? 204 : 404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(name)] || 'application/octet-stream' });
    res.end(files.get(name));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext();
  try {
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(String(error.message).slice(0, 160)));
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    const checks = await runChecks(page, programId);
    return { checks, pageErrors: [...new Set(pageErrors)].slice(0, 5) };
  } finally { await context.close(); server.close(); }
}

async function main() {
  if (!BASE) throw new Error('PRODUCT_LAB_BASE_URL is required');
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const [position, program] of CONFIG.programs.entries()) {
    // Alternate which way goes first so that a slow or busy spell does not always hit the same one.
    for (const way of position % 2 ? [...WAYS].reverse() : WAYS) {
      const result = { program: program.id, way, passed: 0, total: CHECKS[program.id].length };
      try {
        const { jobId, job, seconds } = await build(program, way);
        Object.assign(result, { jobId, seconds, status: job?.status || 'timeout', engine: job?.report?.engine || null,
          fallbackReason: job?.report?.stagedBuilder || null, model: job?.report?.model || null, callsUsed: job?.report?.callsUsed ?? job?.callsUsed ?? null });
        if (job?.status === 'done' && job.downloadUrl) {
          const files = await unpack(job, path.join(OUT, `${program.id}-${way}`));
          Object.assign(result, await openAndCheck(browser, files, program.id));
          result.passed = Object.values(result.checks).filter(Boolean).length;
        }
      } catch (error) { result.error = String(error?.message || error).slice(0, 200); }
      results.push(result);
      console.log('BUILDER_COMPARISON_RESULT=' + JSON.stringify(result));
      await sleep(15000);
    }
  }
  await browser.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ finishedAt: new Date().toISOString(), results }, null, 2));
  const table = ['| Program | Way | Built with | Checks | Seconds | Note |', '|---|---|---|---|---|---|',
    ...results.map(r => `| ${r.program} | ${r.way} | ${r.engine || '-'} | ${r.passed}/${r.total} | ${r.seconds ?? '-'} | ${r.error || r.fallbackReason || r.status || ''} |`)].join('\n');
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + '\n');
}
main().catch(error => { console.error(String(error?.message || error)); process.exitCode = 1; });
