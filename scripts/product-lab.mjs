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
import { productLabAuthorizationHeader } from './product-lab-auth.mjs';
import { shuffleWithSeed, buildJudgePrompt, parseJudgement, summarizeReference } from './product-lab-reference.mjs';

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
  if (checks.requireCompleteEnding && !/[.!?…][”"'»)]*\s*$/.test(text.trim())) failures.push('abrupt_or_incomplete_ending');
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
async function request(route, options = {}) {
  let response = await requestOnce(route, options);
  for (let attempt = 0; attempt < 2 && response.status === 429 && response.json?.code === 'GUEST_RATE_LIMITED'; attempt++) {
    await sleep(61000);
    response = await requestOnce(route, options);
  }
  return response;
}
async function requestOnce(route, { method = 'GET', body, timeoutMs = TIMEOUT } = {}) {
  if (!BASE) throw new Error('PRODUCT_LAB_BASE_URL is required for live mode');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const privileged = route === '/api/projects' || route.startsWith('/api/projects/') || route.startsWith('/api/immogr/search-all');
  if (privileged) headers.authorization = await productLabAuthorizationHeader();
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
  for (const scenario of spec.scenarios.slice(0, CONFIG.defaults.maxChatScenarios)) {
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
  const evaluations = [];
  let totalLatencyMs = 0;
  for (const item of observed) {
    const prompt = [
      'You are a separate Mosaic product-quality evaluator. Evaluate exactly ONE user-visible answer, not the implementation.',
      'Score 0 to 4: 0=failed, 1=poor, 2=mixed, 3=good, 4=excellent.',
      'Assess accuracy, relevance, clarity, completeness and calibration. Respect the user request and explicit constraints. Do not penalize the answer for refusing to invent rates, facts or data.',
      'Do not reward length. Flag unsupported claims and arithmetic errors. Do not invent any facts or numeric values. If unsure, score conservatively.',
      'Return exactly these eight single-line fields and nothing else:',
      'OVERALL_SCORE=0',
      'ACCURACY=0',
      'RELEVANCE=0',
      'CLARITY=0',
      'COMPLETENESS=0',
      'CALIBRATION=0',
      'ISSUES=none or a concise issue',
      'EVIDENCE=a concise explanation grounded in the supplied answer',
      'Workspace: ' + name + '. Rubric: ' + JSON.stringify(spec.rubric),
      'USER PROMPT: ' + String(item.prompt || item.id).slice(0, 2500),
      'ASSISTANT ANSWER: ' + String(item.reply || '').slice(0, 9000),
    ].join('\n\n');
    try {
      const response = await request(CONFIG.workspaces.expert.endpoint, {
        method: 'POST', body: { prompt, history: [{ role: 'user', content: prompt }], brief: { decision: 'Evaluate one answer using the specified rubric.' }, productMode: 'expert' },
      });
      totalLatencyMs += response.durationMs;
      const payload = payloadOf(response.json);
      const raw = String(payload.reply || payload.answer || payload.message || '');
      const scoreOf = label => {
        const match = raw.match(new RegExp('^' + label + '\\s*[:=]\\s*([0-4])\\s*$', 'im'));
        return match ? Number(match[1]) : null;
      };
      const score = scoreOf('OVERALL_SCORE');
      const criteria = { accuracy: scoreOf('ACCURACY'), relevance: scoreOf('RELEVANCE'), clarity: scoreOf('CLARITY'),
        completeness: scoreOf('COMPLETENESS'), calibration: scoreOf('CALIBRATION') };
      const issues = raw.match(/^ISSUES\s*[:=]\s*(.*)$/im)?.[1]?.trim() || '';
      const evidence = raw.match(/^EVIDENCE\s*[:=]\s*(.*)$/im)?.[1]?.trim() || '';
      const valid = response.ok && score !== null && Object.values(criteria).every(value => value !== null);
      evaluations.push({ id: item.id, status: valid ? 'SCORED' : 'NOT_RUN', score, criteria,
        issues: issues && !/^none\.?$/i.test(issues) ? [issues] : [], evidence: evidence.slice(0, 600),
        latencyMs: response.durationMs, ...(valid ? {} : { reason: response.ok ? 'AI evaluator did not follow the required line-based schema.' : 'AI evaluator request failed.', raw: raw.slice(0, 1200) }) });
    } catch (error) {
      evaluations.push({ id: item.id, status: 'NOT_RUN', reason: safeError(error) });
    }
  }
  const scored = evaluations.filter(item => item.status === 'SCORED');
  const answerById = new Map(observed.map(item => [item.id, item.reply]));
  const judgeConsistencyIssues = [];
  for (const item of scored) {
    if (item.id !== 'expert-quantitative') continue;
    const sourceNumbers = extractNumbers(answerById.get(item.id) || '');
    const citedNumbers = extractNumbers(item.evidence || '');
    const unsupported = citedNumbers.filter(value => !sourceNumbers.some(source => Math.abs(source - value) <= 0.02));
    if (unsupported.length) {
      item.issues.push('AI evaluator cited numeric values absent from the original answer: ' + unsupported.join(', '));
      judgeConsistencyIssues.push({ scenarioId: item.id, unsupportedNumericClaims: unsupported });
    }
  }
  const meanScore = scored.length ? Math.round(scored.reduce((sum, item) => sum + item.score, 0) / scored.length * 100) / 100 : null;
  const criteriaComplete = scored.length === observed.length && scored.every(item => Object.values(item.criteria).every(Number.isInteger));
  const criteriaNeedAttention = scored.some(item => item.score < 3 || Object.values(item.criteria).some(value => value < 3) || item.issues.length > 0);
  const criticalIssues = judgeConsistencyIssues.length ? [{ code: 'AI_JUDGE_EVIDENCE_MISMATCH', details: judgeConsistencyIssues }] : [];
  const status = !criteriaComplete ? 'INCOMPLETE' : (criteriaNeedAttention || criticalIssues.length) ? 'NEEDS_ATTENTION' : 'PASS';
  return { status, latencyMs: totalLatencyMs, scenarios: evaluations, meanScore, scoreScale: '0-4',
    scoreCoverage: scored.length / observed.length, criticalIssues, judgeConsistencyIssues,
    method: 'One separate Expert-workspace evaluation per answer. Numeric evidence is cross-checked against the original answer; this is not an independent human/blinded audit.' };
}
function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}

async function runReferenceEvaluation() {
  const reference = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/product-lab-reference.json'), 'utf8'));
  const answers = [];
  for (const question of reference.questions) {
    const endpoint = CONFIG.workspaces[question.workspace]?.endpoint;
    try {
      const res = await request(endpoint, { method: 'POST', body: { prompt: question.prompt, history: [{ role: 'user', content: question.prompt }], brief: { decision: question.prompt }, productMode: question.workspace } });
      const payload = payloadOf(res.json);
      answers.push({ question, reply: String(payload.reply || payload.answer || payload.message || ''), ok: res.ok });
    } catch (error) { answers.push({ question, reply: '', ok: false, error: safeError(error) }); }
    await sleep(GAP);
  }
  // Blinding: answers are judged in a seeded random order under neutral labels; the judge never receives workspace, model or provider.
  const order = shuffleWithSeed(answers.map((item, index) => index), report.runId);
  const results = [];
  for (const [position, index] of order.entries()) {
    const { question, reply, ok } = answers[index];
    if (!ok || !reply) { results.push({ id: question.id, status: 'NOT_RUN', reason: 'no_answer', coverage: 0, wrongClaims: [] }); continue; }
    try {
      const prompt = buildJudgePrompt(question, reply, String.fromCharCode(65 + (position % 26)));
      const judged = await request(CONFIG.workspaces.expert.endpoint, { method: 'POST', body: { prompt, history: [{ role: 'user', content: prompt }], brief: { decision: 'Grade one answer against reference facts.' }, productMode: 'expert' } });
      const raw = String(payloadOf(judged.json).reply || payloadOf(judged.json).answer || payloadOf(judged.json).message || '');
      const verdict = parseJudgement(raw, question);
      results.push({ id: question.id, workspace: question.workspace, status: judged.ok && verdict.complete ? 'SCORED' : 'NOT_RUN', coverage: verdict.coverage, factsMissing: verdict.factsMissing, wrongClaims: verdict.wrongClaims });
    } catch (error) { results.push({ id: question.id, status: 'NOT_RUN', reason: safeError(error), coverage: 0, wrongClaims: [] }); }
    await sleep(GAP);
  }
  return { ...summarizeReference(results, reference.passCoverage), method: 'Blinded: seeded shuffled order, neutral labels, judge sees only question, reference facts and one answer. Coverage is counted from per-fact yes/no lines.', results };
}

async function runArchitect() {
  const result = { status: 'BLOCKED', rubric: CONFIG.workspaces.architect.rubric, evidence: {}, limitations: [] };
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
    // The staged builder writes the program file by file and may hand the queue back in between.
    const deadline = Date.now() + Math.max(TIMEOUT, 12 * 60 * 1000);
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
        const headers = { authorization: await productLabAuthorizationHeader() };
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
        // The scenario asks for a dependency-free static app, so package.json is recorded but not required.
        const archivePass = unsafe.length === 0 && hasIndexHtml && secretLikeFileCount === 0;
        archive = { status: archivePass ? 'OBSERVED' : 'FAIL', bytes: bytes.byteLength,
          fileCount: entries.length, unsafePathCount: unsafe.length, hasIndexHtml, hasPackageJson,
          secretLikeFileCount, artifactFile: 'architect-artifact.zip', paths: entries.slice(0, 100).map(file => file.name) };
      } finally { clearTimeout(timer); }
    }
    result.evidence = { projectId, jobId, buildStatus: job.status, outcome: job.outcome || null,
      fileCount: Array.isArray(job.files) ? job.files.length : null, report: job.report || null, archive };
    const scaffoldOnly = job.report?.failureReason === 'model_file_manifest_unavailable_fallback_scaffold';
    if (scaffoldOnly) result.error = 'ARCHITECT_MODEL_PRODUCED_NO_APPLICATION';
    if (job.report?.failureReason === 'syntax_errors') result.error = 'ARCHITECT_SOURCE_SYNTAX_ERRORS';
    result.status = scaffoldOnly ? 'FAIL' : job.status === 'done' && archive.status === 'OBSERVED' ? 'OBSERVED' : job.status === 'done' ? 'PARTIAL' : 'FAIL';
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
      identityIntegrity: localCards.length ? (ids.length === uniqueIds.size ? 'PASS' : 'NEEDS_ATTENTION') : 'NOT_SCORABLE',
      sampleStatus: localCards.length ? 'SCORED' : 'NO_CARDS_TO_SCORE',
      interpretation: 'Archive-card evidence metrics only; completeness cannot be inferred from an empty or partial archive.' };
  } catch (error) { result.localSearchStatus = 'BLOCKED'; result.evidence.local = { error: safeError(error) }; }
  result.externalSearchStatus = 'DEFERRED_TO_USER_BROWSER';
  result.evidence.external = { status: 'DEFERRED_TO_USER_BROWSER', reason: 'The real ImmoGR browser journey performs the single bounded external search through the visible button; no duplicate API search is issued.' };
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
    report.referenceEvaluation = await runReferenceEvaluation();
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
    report.referenceEvaluation ? `- Blinded reference evaluation: ${report.referenceEvaluation.status}${report.referenceEvaluation.meanCoverage !== undefined ? ', mean fact coverage ' + report.referenceEvaluation.meanCoverage : ''} (${report.referenceEvaluation.scored}/${report.referenceEvaluation.total} scored).` : '- Blinded reference evaluation: NOT_RUN in plan mode.',
    '- Architect runtime execution is intentionally isolated from the application host.',
    '- ImmoGR local archive reads are read-only; external discovery runs once through the visible UI and candidates are never auto-imported.',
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
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\n');
  console.log(JSON.stringify({ report: jsonPath, statuses: Object.fromEntries(Object.entries(report.workspaces).map(([k,v]) => [k,v.status])) }));
}
main().catch(error => { console.error(safeError(error)); process.exitCode = 1; });
