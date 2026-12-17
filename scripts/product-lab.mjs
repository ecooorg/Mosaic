#!/usr/bin/env node
/**
 * Mosaic Product Lab: bounded end-to-end evaluation runner.
 * Live calls are opt-in. Reports distinguish infrastructure, product and quality evidence.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/product-lab-scenarios.json'), 'utf8'));
const args = new Set(process.argv.slice(2));
const env = process.env;
const BASE = String(env.PRODUCT_LAB_BASE_URL || env.EVAL_BASE_URL || '').replace(/\/+$/, '');
const TIMEOUT = Math.max(10000, Number(env.PRODUCT_LAB_TIMEOUT_MS) || CONFIG.defaults.timeoutMs);
const GAP = Math.max(0, Number(env.PRODUCT_LAB_REQUEST_GAP_MS) || CONFIG.defaults.requestGapMs);
const OUT = path.resolve(ROOT, env.PRODUCT_LAB_OUT_DIR || 'artifacts/product-lab');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const now = () => new Date().toISOString();
const redact = value => String(value || '').replace(/Bearer\s+[^\s]+/gi, 'Bearer [REDACTED]').slice(0, 500);
const report = {
  schemaVersion: 1, runId: crypto.randomUUID(), startedAt: now(),
  mode: args.has('--live') ? 'live' : 'plan',
  repository: 'ecooorg/Mosaic', dataRepository: 'ecooorg/Mosaic-data',
  baseUrl: BASE ? new URL(BASE).origin : 'NOT_CONFIGURED', workspaces: {}, limitations: [],
};

function checkReply(reply, checks = {}) {
  const text = String(reply || '');
  const failures = [];
  if (checks.minReplyChars && text.trim().length < checks.minReplyChars) failures.push('reply_too_short');
  if (checks.mustContainAny?.length && !checks.mustContainAny.some(x => text.toLowerCase().includes(x.toLowerCase()))) failures.push('missing_expected_concept');
  return { passed: failures.length === 0, failures, replyChars: text.length };
}
function safeError(error) {
  return redact(error?.message || error || 'UNKNOWN_ERROR').replace(/https?:\/\/[^\s]+/g, '[URL]');
}
async function request(route, { method = 'GET', body, timeoutMs = TIMEOUT } = {}) {
  if (!BASE) throw new Error('PRODUCT_LAB_BASE_URL is required for live mode');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (env.PRODUCT_LAB_SESSION_TOKEN) headers.authorization = `Bearer ${env.PRODUCT_LAB_SESSION_TOKEN}`;
  else if (env.PRODUCT_LAB_GUEST !== '0') headers['X-Mosaic-Guest'] = '1';
  try {
    const started = Date.now();
    const response = await fetch(BASE + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal,
    });
    const raw = await response.text();
    let json = null; try { json = JSON.parse(raw); } catch { /* preserve status only */ }
    return { status: response.status, ok: response.ok, durationMs: Date.now() - started, json, text: raw.slice(0, 600) };
  } finally { clearTimeout(timer); }
}
function payloadOf(json) { return json?.data ?? json?.result ?? json ?? {}; }

async function runChat(name, spec) {
  const records = [];
  for (const scenario of spec.scenarios) {
    const history = scenario.turns || [{ role: 'user', content: scenario.prompt }];
    const prompt = history.at(-1)?.content || scenario.prompt;
    const started = Date.now();
    try {
      const res = await request(spec.endpoint, { method: 'POST', body: { prompt, history, brief: { decision: prompt }, productMode: name } });
      const payload = payloadOf(res.json);
      const reply = String(payload.reply || payload.answer || payload.message || '');
      records.push({
        id: scenario.id, status: res.ok && reply ? 'OBSERVED' : 'FAIL',
        httpStatus: res.status, latencyMs: res.durationMs,
        provider: payload.provider || res.json?.meta?.provider || null,
        model: payload.model || res.json?.meta?.model || null,
        check: checkReply(reply, scenario.checks), reply,
        error: res.ok && reply ? null : redact(payload.error || res.text || 'EMPTY_REPLY'),
        totalMs: Date.now() - started,
      });
    } catch (error) {
      records.push({ id: scenario.id, status: 'BLOCKED', error: safeError(error), latencyMs: Date.now() - started });
    }
    await sleep(GAP);
  }
  const observed = records.filter(x => x.status === 'OBSERVED');
  return {
    status: records.every(x => x.status === 'OBSERVED') ? 'OBSERVED' : observed.length ? 'PARTIAL' : 'BLOCKED',
    scenarios: records,
    metrics: {
      attempted: records.length, observed: observed.length,
      meanLatencyMs: observed.length ? Math.round(observed.reduce((a, x) => a + x.latencyMs, 0) / observed.length) : null,
      p95LatencyMs: percentile(observed.map(x => x.latencyMs), 0.95),
      deterministicChecksPassed: observed.filter(x => x.check.passed).length,
      qualityAssessment: 'NOT_RUN — requires independent blinded evaluator or human review',
    },
  };
}
function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}

async function runArchitect() {
  const result = { status: 'BLOCKED', rubric: CONFIG.workspaces.architect.rubric, evidence: {}, limitations: [] };
  if (!env.PRODUCT_LAB_SESSION_TOKEN) {
    result.limitations.push('Architect project/build APIs require an authenticated user session; set PRODUCT_LAB_SESSION_TOKEN from the isolated staging test account.');
    return result;
  }
  try {
    const created = await request('/api/projects', { method: 'POST', body: {
      name: `product-lab-${Date.now()}`,
      state: { passport: { status: 'confirmed', projectType: 'web_app', goal: CONFIG.workspaces.architect.scenario.request,
        users: 'A single person', inputsOutputs: 'Tasks in and task list out', constraints: 'No external services',
        securityData: 'Test data only', successCriteria: 'Add, complete, filter, delete and persist tasks',
        budget: { calls: 30, tokens: 120000, executorRuns: 0 }, executor: 'manual', humanLevel: 'supervised' } },
    }});
    if (!created.ok) throw new Error(`project_create_http_${created.status}`);
    const projectId = payloadOf(created.json)?.id;
    if (!projectId) throw new Error('project_create_missing_id');
    const build = await request(`/api/projects/${encodeURIComponent(projectId)}/code/build`, {
      method: 'POST', timeoutMs: TIMEOUT, body: { goal: CONFIG.workspaces.architect.scenario.request, engine: 'staged' },
    });
    if (!build.ok) throw new Error(`architect_build_http_${build.status}`);
    const jobId = payloadOf(build.json)?.jobId;
    if (!jobId) throw new Error('architect_build_missing_job_id');
    const deadline = Date.now() + TIMEOUT;
    let job = null;
    while (Date.now() < deadline) {
      await sleep(4000);
      const poll = await request(`/api/projects/${encodeURIComponent(projectId)}/code/build/${encodeURIComponent(jobId)}`);
      job = payloadOf(poll.json);
      if (['done', 'failed', 'cancelled'].includes(job?.status)) break;
    }
    if (!job || !['done', 'failed', 'cancelled'].includes(job.status)) throw new Error('architect_build_timeout');
    const artifactUrl = job.downloadUrl || job.artifactUrl || null;
    let archive = { status: 'NOT_RUN', reason: 'No downloadable artifact URL in completed build response.' };
    if (artifactUrl) {
      const url = new URL(artifactUrl, BASE);
      if (url.origin !== new URL(BASE).origin) throw new Error('architect_artifact_origin_mismatch');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT);
      try {
        const headers = env.PRODUCT_LAB_SESSION_TOKEN ? { authorization: `Bearer ${env.PRODUCT_LAB_SESSION_TOKEN}` } : {};
        const downloaded = await fetch(url, { headers, signal: controller.signal });
        if (!downloaded.ok) throw new Error(`architect_artifact_http_${downloaded.status}`);
        const bytes = await downloaded.arrayBuffer();
        if (bytes.byteLength > 25 * 1024 * 1024) throw new Error('architect_archive_exceeds_25mb_limit');
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(path.join(OUT, 'architect-artifact.zip'), Buffer.from(bytes));
        const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
        const entries = Object.values(zip.files).filter(file => !file.dir);
        const unsafe = entries.filter(file => file.name.startsWith('/') || file.name.includes('\\') || file.name.split('/').includes('..'));
        const names = entries.map(file => file.name.toLowerCase());
        const hasIndexHtml = names.some(name => name === 'index.html' || name.endsWith('/index.html'));
        const hasPackageJson = names.some(name => name === 'package.json' || name.endsWith('/package.json'));
        const secretPatterns = [/(?:api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{12,}/i, /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/];
        let secretLikeFileCount = 0;
        for (const file of entries) {
          if (file._data?.uncompressedSize > 2 * 1024 * 1024) continue;
          const text = await file.async('string');
          if (secretPatterns.some(pattern => pattern.test(text))) secretLikeFileCount++;
        }
        const archivePass = unsafe.length === 0 && hasIndexHtml && hasPackageJson && secretLikeFileCount === 0;
        archive = { status: archivePass ? 'OBSERVED' : 'FAIL', bytes: bytes.byteLength,
          fileCount: entries.length, unsafePathCount: unsafe.length, hasIndexHtml, hasPackageJson,
          secretLikeFileCount, artifactFile: 'architect-artifact.zip', paths: entries.slice(0, 100).map(file => file.name) };
      } finally { clearTimeout(timer); }
    }
    result.evidence = { projectId, jobId, buildStatus: job.status, outcome: job.outcome || null,
      fileCount: Array.isArray(job.files) ? job.files.length : null, report: job.report || null, archive };
    result.status = job.status === 'done' && archive.status === 'OBSERVED' ? 'PARTIAL' : job.status === 'done' ? 'PARTIAL' : 'FAIL';
    result.limitations.push('The follow-on Product Lab workflow runs dependency installation without lifecycle scripts, builds inside a no-network Docker container and tests the app in Chromium with all external requests blocked. Generated code is never executed on the application host.');
  } catch (error) { result.status = 'FAIL'; result.error = safeError(error); }
  return result;
}

async function runImmoGR() {
  const result = { status: 'NOT_RUN', rubric: CONFIG.workspaces.immogr.rubric, evidence: {} };
  try {
    const status = await request('/api/immogr/status');
    if (!status.ok) throw new Error(`immogr_status_http_${status.status}`);
    result.evidence.status = payloadOf(status.json);
    result.status = 'OBSERVED';
  } catch (error) { result.status = 'BLOCKED'; result.error = safeError(error); return result; }
  result.status = 'PARTIAL';
  result.searchStatus = 'BLOCKED';
  result.searchReason = 'The current staging Worker /api/immogr/process performs external current-listing discovery via Tavily/Brave. The ImmoGR New search contract is archive-only locality extraction. This endpoint was deliberately not invoked; correct the route before live search acceptance.';
  result.qualityAssessment = 'NOT_RUN — requires locality archive coverage and property-card evidence review under IMMOGR_ACCEPTANCE_CRITERIA.md.';
  return result;
}

async function main() {
  if (!args.has('--live')) {
    report.workspaces = Object.fromEntries(Object.entries(CONFIG.workspaces).map(([name, spec]) => [name, {
      status: 'PLANNED', scenarioCount: spec.scenarios?.length || 1, rubric: spec.rubric,
    }]));
    report.limitations.push('Plan mode makes no network calls and changes no application data.');
  } else {
    report.workspaces.simple = await runChat('simple', CONFIG.workspaces.simple);
    report.workspaces.expert = await runChat('expert', CONFIG.workspaces.expert);
    report.workspaces.architect = await runArchitect();
    report.workspaces.immogr = await runImmoGR();
  }
  report.finishedAt = now();
  fs.mkdirSync(OUT, { recursive: true });
  const jsonPath = path.join(OUT, `${report.runId}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  const summary = [
    '# Mosaic Product Lab',
    '',
    `Run: ${report.runId}`,
    `Mode: ${report.mode}`,
    `Started: ${report.startedAt}`,
    `Finished: ${report.finishedAt}`,
    '',
    '| Workspace | Status | Details |',
    '|---|---|---|',
    ...Object.entries(report.workspaces).map(([name, value]) => `| ${name} | ${value.status} | ${value.metrics ? `${value.metrics.observed}/${value.metrics.attempted} observed; mean ${value.metrics.meanLatencyMs ?? 'n/a'} ms` : value.limitations?.join(' ') || value.searchReason || ''} |`),
    '',
    '## Evidence boundaries',
    '- Latency is measured client-side from request start to response completion.',
    '- Rule checks are smoke assertions, not an independent semantic quality score.',
    '- Semantic quality remains NOT_RUN until a blinded evaluator or human reviewer scores the raw answers.',
    '- Architect runtime execution is intentionally isolated from the application host.',
    '- ImmoGR live search is deliberately blocked until the staging route conforms to the archive-only product contract.',
    '',
    `JSON evidence: ${jsonPath}`,
  ].join('\n');
  fs.writeFileSync(path.join(OUT, `${report.runId}.md`), summary);
  const reviewTemplate = {
    runId: report.runId,
    instruction: 'Score only from the captured evidence. Use 0-4 (0 failed, 1 poor, 2 mixed, 3 good, 4 excellent); add a short evidence note. Leave score null when evidence is insufficient.',
    scale: { 0: 'failed', 1: 'poor', 2: 'mixed', 3: 'good', 4: 'excellent' },
    reviews: [],
  };
  for (const [workspace, value] of Object.entries(report.workspaces)) {
    const rubric = CONFIG.workspaces[workspace]?.rubric || [];
    const records = value.scenarios || (value.evidence ? [value] : []);
    for (const record of records) {
      reviewTemplate.reviews.push({
        workspace, scenarioId: record.id || workspace,
        criteria: rubric.map(criterion => ({ criterion, score: null, evidence: '' })),
        overallScore: null, reviewerNotes: '',
      });
    }
  }
  fs.writeFileSync(path.join(OUT, `${report.runId}.review-template.json`), JSON.stringify(reviewTemplate, null, 2));
  console.log(summary);
  // Keep machine-readable, synthetic-scenario evidence in the Actions log so an assistant can inspect it without artifact downloads.
  console.log('PRODUCT_LAB_REPORT_JSON=' + JSON.stringify(report));
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\\n');
  console.log(JSON.stringify({ report: jsonPath, statuses: Object.fromEntries(Object.entries(report.workspaces).map(([k,v]) => [k,v.status])) }));
}
main().catch(error => { console.error(safeError(error)); process.exitCode = 1; });
