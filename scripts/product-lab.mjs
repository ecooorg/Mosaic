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

function extractNumbers(value) {
  const candidates = String(value || '').replace(/\\,/g, ' ').match(/[+-]?\d[\d\s.,]*/g) || [];
  return candidates.map(token => {
    let number = token.replace(/\s/g, '').replace(/[^\d.,+-]/g, '');
    if (number.includes(',') && number.includes('.')) {
      if (number.lastIndexOf(',') > number.lastIndexOf('.')) number = number.replace(/\./g, '').replace(',', '.');
      else number = number.replace(/,/g, '');
    } else if (number.includes(',')) {
      const decimals = number.length - number.lastIndexOf(',') - 1;
      number = decimals === 1 || decimals === 2 ? number.replace(',', '.') : number.replace(/,/g, '');
    }
    return Number(number);
  }).filter(Number.isFinite);
}
function checkReply(reply, checks = {}) {
  const text = String(reply || '');
  const failures = [];
  if (checks.minReplyChars && text.trim().length < checks.minReplyChars) failures.push('reply_too_short');
  if (checks.mustContainAny?.length && !checks.mustContainAny.some(x => text.toLowerCase().includes(x.toLowerCase()))) failures.push('missing_expected_concept');
  const numbers = extractNumbers(text);
  for (const expected of checks.expectedNumbers || []) {
    if (!numbers.some(actual => Math.abs(actual - Number(expected)) <= Number(checks.numberTolerance ?? 0.02))) failures.push('missing_expected_number_' + expected);
  }
  return { passed: failures.length === 0, failures, replyChars: text.length,
    expectedNumbersFound: (checks.expectedNumbers || []).filter(expected => numbers.some(actual => Math.abs(actual - Number(expected)) <= Number(checks.numberTolerance ?? 0.02))) };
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
        id: scenario.id, prompt, status: res.ok && reply ? 'OBSERVED' : 'FAIL',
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
  const quality = await evaluateChatBatch(name, spec, observed);
  return {
    status: records.every(x => x.status === 'OBSERVED') ? 'OBSERVED' : observed.length ? 'PARTIAL' : 'BLOCKED',
    scenarios: records,
    metrics: {
      attempted: records.length, observed: observed.length,
      meanLatencyMs: observed.length ? Math.round(observed.reduce((a, x) => a + x.latencyMs, 0) / observed.length) : null,
      p95LatencyMs: percentile(observed.map(x => x.latencyMs), 0.95),
      deterministicChecksPassed: observed.filter(x => x.check.passed).length,
      qualityAssessment: quality.status,
      aiJudge: quality,
    },
  };
}
async function evaluateChatBatch(name, spec, observed) {
  if (!observed.length) return { status: 'NOT_RUN', reason: 'No successful replies to evaluate.' };
  const evidence = observed.map(item => ({ id: item.id, prompt: item.prompt || item.id, reply: item.reply }));
  const prompt = [
    'You are a separate Mosaic product-quality evaluator pass. Do not claim independence from the answering model. Evaluate the supplied user-visible answers, not the implementation.',
    'Score each criterion from 0 to 4: 0=failed, 1=poor, 2=mixed, 3=good, 4=excellent.',
    'Judge factual correctness, relevance, completeness, clarity, calibrated uncertainty, and task usefulness.',
    'Do not reward length. Flag unsupported claims and arithmetic errors. If evidence is insufficient, use null.',
    'Return ONLY valid JSON: {"overall":"PASS|NEEDS_ATTENTION|INCOMPLETE","scenarios":[{"id":"...","score":0,"criteria":{"accuracy":0,"relevance":0,"clarity":0,"completeness":0,"calibration":0},"strengths":["..."],"issues":["..."],"evidence":"short quote or explanation"}],"criticalIssues":["..."]}',
    'A scenario passes at mean >= 3 and no critical factual error. Overall PASS only if every scenario passes.',
    'Workspace: ' + name + '. Rubric: ' + JSON.stringify(spec.rubric),
    'Observed user prompts and answers: ' + JSON.stringify(evidence),
  ].join('\n\n');
  try {
    const response = await request(CONFIG.workspaces.expert.endpoint, {
      method: 'POST', body: { prompt, history: [{ role: 'user', content: prompt }], brief: { decision: 'Evaluate answer quality using supplied evidence.' }, productMode: 'expert' },
    });
    const payload = payloadOf(response.json);
    const raw = String(payload.reply || payload.answer || payload.message || '');
    if (!response.ok) return { status: 'NOT_RUN', reason: 'AI judge request failed.', httpStatus: response.status, latencyMs: response.durationMs };
    const parseCandidate = value => {
      const cleaned = String(value || '').replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
      const first = cleaned.indexOf('{'), last = cleaned.lastIndexOf('}');
      if (first < 0 || last <= first) throw new Error('AI_JUDGE_JSON_OBJECT_MISSING');
      return JSON.parse(cleaned.slice(first, last + 1));
    };
    let parsed;
    let judgeLatencyMs = response.durationMs;
    try { parsed = parseCandidate(raw); }
    catch {
      // One bounded repair attempt handles models that return almost-valid JSON with quoting errors.
      const repairPrompt = 'Repair the following evaluator result into valid JSON only. Preserve its scores and evidence; do not add new claims. Required shape: {"overall":"PASS|NEEDS_ATTENTION|INCOMPLETE","scenarios":[{"id":"...","score":0,"criteria":{"accuracy":0,"relevance":0,"clarity":0,"completeness":0,"calibration":0},"strengths":[],"issues":[],"evidence":""}],"criticalIssues":[]}. Invalid response: ' + raw.slice(0, 9000);
      const repaired = await request(CONFIG.workspaces.expert.endpoint, {
        method: 'POST', body: { prompt: repairPrompt, history: [{ role: 'user', content: repairPrompt }], brief: { decision: 'Repair evaluator JSON without changing evidence.' }, productMode: 'expert' },
      });
      judgeLatencyMs += repaired.durationMs;
      const repairedPayload = payloadOf(repaired.json);
      const repairedText = String(repairedPayload.reply || repairedPayload.answer || repairedPayload.message || '');
      if (!repaired.ok) return { status: 'NOT_RUN', reason: 'AI judge JSON repair request failed.', httpStatus: repaired.status, latencyMs: judgeLatencyMs };
      try { parsed = parseCandidate(repairedText); }
      catch { return { status: 'NOT_RUN', reason: 'AI judge and one JSON repair attempt both returned invalid JSON.', latencyMs: judgeLatencyMs }; }
    }
    const scenarios = Array.isArray(parsed.scenarios) ? parsed.scenarios : [];
    const valid = scenarios.length === observed.length && scenarios.every(item =>
      typeof item.id === 'string' && Number.isFinite(item.score) && item.score >= 0 && item.score <= 4
      && item.criteria && Object.values(item.criteria).every(value => value === null || (Number.isInteger(value) && value >= 0 && value <= 4)));
    if (!valid) return { status: 'NOT_RUN', reason: 'AI judge response did not satisfy the evaluation schema.', latencyMs: judgeLatencyMs, raw: raw.slice(0, 1500) };
    const answerById = new Map(observed.map(item => [item.id, item.reply]));
    const judgeConsistencyIssues = [];
    for (const item of scenarios) {
      if (item.id !== 'expert-quantitative') continue;
      const sourceNumbers = extractNumbers(answerById.get(item.id) || '');
      const citedNumbers = extractNumbers(item.evidence || '');
      const unsupported = citedNumbers.filter(value => !sourceNumbers.some(source => Math.abs(source - value) <= 0.02));
      if (unsupported.length) {
        item.issues = [...(Array.isArray(item.issues) ? item.issues : []), 'AI evaluator cited numeric values absent from the original answer: ' + unsupported.join(', ')];
        judgeConsistencyIssues.push({ scenarioId: item.id, unsupportedNumericClaims: unsupported });
      }
    }
    const criticalIssues = Array.isArray(parsed.criticalIssues) ? parsed.criticalIssues : [];
    if (judgeConsistencyIssues.length) criticalIssues.push({ code: 'AI_JUDGE_EVIDENCE_MISMATCH', details: judgeConsistencyIssues });
    return { status: judgeConsistencyIssues.length ? 'NEEDS_ATTENTION' : parsed.overall === 'PASS' || parsed.overall === 'NEEDS_ATTENTION' ? parsed.overall : 'INCOMPLETE',
      latencyMs: judgeLatencyMs, scenarios, criticalIssues, judgeConsistencyIssues,
      method: 'Separate AI evaluator pass using the Expert workspace; numeric claims are cross-checked against the original answer. Not an independent human/blinded audit.' };
  } catch (error) { return { status: 'NOT_RUN', reason: safeError(error) }; }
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
  const localityId = String(CONFIG.workspaces.immogr.defaultLocalityId || '');
  const result = { status: 'NOT_RUN', rubric: CONFIG.workspaces.immogr.rubric, localityId: localityId || null, evidence: {}, limitations: [] };
  try {
    const status = await request('/api/immogr/status');
    if (!status.ok) throw new Error('immogr_status_http_' + status.status);
    result.evidence.status = payloadOf(status.json);
  } catch (error) { result.status = 'BLOCKED'; result.error = safeError(error); return result; }
  if (!localityId) { result.status = 'BLOCKED'; result.error = 'PRODUCT_LAB_IMMOGR_LOCALITY_NOT_CONFIGURED'; return result; }
  try {
    if (!env.PRODUCT_LAB_SESSION_TOKEN) throw new Error('IMMOGR_LOCAL_SEARCH_REQUIRES_PRODUCT_LAB_SESSION_TOKEN');
    let offset = 0, pages = 0, totalBytes = 0; const cards = [];
    while (pages < 128) {
      const page = await request('/api/immogr/search-all?offset=' + offset, { method: 'POST', body: {} });
      const data = payloadOf(page.json);
      if (!page.ok || !page.json?.success || data.localityId !== 'all' || !Array.isArray(data.cards)) throw new Error('immogr_local_archive_page_http_' + page.status);
      cards.push(...data.cards); pages++; totalBytes = Number(data.page?.totalBytes || totalBytes);
      const next = data.page?.nextOffset;
      if (next == null) break;
      if (!Number.isSafeInteger(next) || next <= offset) throw new Error('IMMOGR_INVALID_ARCHIVE_CURSOR');
      offset = next;
    }
    const localCards = cards.filter(card => String(card.localityId || '') === localityId);
    const ids = localCards.map(card => String(card.propertyId || card.id || '')).filter(Boolean);
    const uniqueIds = new Set(ids);
    const sourced = localCards.filter(card => Array.isArray(card.evidence) && card.evidence.some(item => /^https?:\/\//i.test(String(item.url || ''))));
    const rentalEvidence = localCards.filter(card => Array.isArray(card.rentalEpisodes) && card.rentalEpisodes.length > 0);
    result.evidence.local = { status: 'OBSERVED', mode: 'canonical-archive-read-only', pages, totalBytes, totalCards: cards.length,
      localityCards: localCards.length, uniquePropertyIds: uniqueIds.size, duplicatePropertyIds: ids.length - uniqueIds.size,
      cardsWithSourceEvidence: sourced.length, cardsWithRentalEpisodes: rentalEvidence.length,
      cards: localCards.slice(0, 100).map(card => ({ propertyId: card.propertyId || card.id, title: card.title || card.displayName,
        localityId: card.localityId, address: card.address || null, evidenceCount: card.evidence?.length || 0,
        rentalEpisodeCount: card.rentalEpisodes?.length || 0, status: card.reviewStatus || null })) };
    result.localSearchStatus = 'OBSERVED';
    result.localQuality = { scoreableCards: localCards.length, sourceCoverage: localCards.length ? sourced.length / localCards.length : 0,
      rentalEvidenceCoverage: localCards.length ? rentalEvidence.length / localCards.length : 0,
      identityIntegrity: ids.length === uniqueIds.size ? 'PASS' : 'NEEDS_ATTENTION',
      interpretation: 'Archive-card evidence metrics only; completeness cannot be inferred from an empty or partial archive.' };
  } catch (error) { result.localSearchStatus = 'BLOCKED'; result.evidence.local = { error: safeError(error) }; }
  if (env.PRODUCT_LAB_SESSION_TOKEN) {
    result.externalSearchStatus = 'DEFERRED_TO_USER_BROWSER';
    result.evidence.external = { status: 'DEFERRED_TO_USER_BROWSER', reason: 'The real ImmoGR UI browser journey performs the one bounded external search to avoid duplicate provider calls.' };
  } else {
    try {
      const started = Date.now();
      let response = null, data = null;
      for (let attempt = 0; attempt < 19; attempt++) {
        response = await request('/api/immogr/external-search', { method: 'POST', body: { localityId }, timeoutMs: Math.max(TIMEOUT, 480000) });
        data = payloadOf(response.json);
        if (response.status === 409 && (data.retryable || data.status === 'already_running') && attempt < 18) { await sleep(10000); continue; }
        break;
      }
      if (!response?.ok || !response.json?.success) throw new Error('immogr_external_search_http_' + (response?.status || 'NO_RESPONSE'));
      const candidates = Array.isArray(data.candidates) ? data.candidates : [];
      const validSource = candidates.filter(item => /^https?:\/\//i.test(String(item.url || item.sourceUrl || '')));
      const scoped = candidates.filter(item => String(item.localityId || item.locality || '') === localityId);
      const ids = candidates.map(item => String(item.id || item.leadId || item.url || '')).filter(Boolean);
      const unique = new Set(ids);
      result.evidence.external = { status: 'OBSERVED', mode: 'public-web-discovery-unverified-leads', durationMs: Date.now() - started,
        discoveryStatus: data.status || null, queries: Number(data.queries || 0), resultsCount: Number(data.resultsCount || candidates.length),
        newLeads: Number(data.newLeads || 0), updatedLeads: Number(data.updatedLeads || 0), candidateCount: candidates.length,
        candidatesWithOriginalUrl: validSource.length, candidatesScopedToLocality: scoped.length,
        duplicateCandidateKeys: ids.length - unique.size, autoImportedIntoCanonicalRegistry: false,
        candidates: candidates.slice(0, 100).map(item => ({ title: item.title || item.displayName || null,
          localityId: item.localityId || item.locality || null, url: item.url || item.sourceUrl || null,
          source: item.source || item.provider || null, status: item.status || item.reviewStatus || 'unverified' })) };
      result.externalSearchStatus = 'OBSERVED';
      result.externalQuality = { sourceUrlCoverage: candidates.length ? validSource.length / candidates.length : 0,
        localityScopeCoverage: candidates.length ? scoped.length / candidates.length : 0,
        identityIntegrity: ids.length === unique.size ? 'PASS' : 'NEEDS_ATTENTION',
        unverifiedLeads: candidates.length, interpretation: 'Search candidates are not verified property records; source pages and rental-history evidence still require validation.' };
    } catch (error) { result.externalSearchStatus = 'BLOCKED'; result.evidence.external = { error: safeError(error) }; }
  }
  result.status = result.localSearchStatus === 'OBSERVED' && ['OBSERVED','DEFERRED_TO_USER_BROWSER'].includes(result.externalSearchStatus) ? 'OBSERVED' : 'PARTIAL';
  result.qualityAssessment = 'Automated structural evidence captured. Property truth, historical rental eligibility, source/page completeness and owner/contact attribution still need deeper source-level validation.';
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
