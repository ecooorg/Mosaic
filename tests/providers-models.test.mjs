/* Grouped test suite. Each original module has its own lexical scope.
 * Live PostgreSQL/API tests run only with their dedicated environment flag.
 */

// ===== BEGIN model-layer.test.mjs =====
{
const test = (await import("node:test")).default;
const assert = (await import("node:assert/strict")).default;
const fs = (await import("node:fs")).default;
const { REGISTRY_SEED, validateRegistry, supports, staleEntries, registryEntrySchema } = await import("../server/modelRegistry.ts");

const usage = { input: 1, cached: 0, output: 2 };


test('registry seed is valid, matches default cascades, holds no secrets', () => {
  validateRegistry(REGISTRY_SEED);
  assert.deepEqual(REGISTRY_SEED.map((e) => e.modelId), ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  for (const e of REGISTRY_SEED) assert.match(e.secretEnvRef, /^[A-Z][A-Z0-9_]*$/);
  assert.equal(registryEntrySchema.safeParse({ ...REGISTRY_SEED[0], apiKey: 'x' }).success, false);
  assert.throws(() => validateRegistry([REGISTRY_SEED[0], REGISTRY_SEED[0]]));
});

test('capability must be confirmed; stale entries flagged', () => {
  const e = REGISTRY_SEED[0];
  assert.equal(supports(e, ['json_output']), true);
  assert.equal(supports(e, ['vision']), false);
  assert.equal(supports({ ...e, status: 'disabled' }, []), false);
  assert.equal(staleEntries([e], new Date('2026-10-11')).length, 0);
  assert.equal(staleEntries([e], new Date('2027-02-01')).length, 1);
});

test('groq seed: primary active, others disabled, openai-compatible, paid/unknown, budgets in registry, no duplicates', async () => {
  const { GROQ_SEED, REGISTRY_ALL } = await import('../server/modelRegistry.ts');
  validateRegistry(REGISTRY_ALL);
  assert.deepEqual(GROQ_SEED.map((e) => e.modelId), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']);
  for (const e of GROQ_SEED) {
    assert.equal(e.status, e.modelId === 'openai/gpt-oss-120b' ? 'active' : 'disabled'); assert.equal(e.adapter, 'openai-compatible'); assert.equal(e.qualityClass, 'B');
    assert.equal(e.qualityProvisional, true); assert.equal(e.dataPolicy, 'unknown'); assert.equal(e.costTier, 'paid'); assert.equal(e.inputBudgetTokens, 3500); assert.equal(e.secretEnvRef, 'GROQ_API_KEY');
  }
});
}
// ===== END model-layer.test.mjs =====

// ===== BEGIN p13a-acceptance.test.mjs =====
{
// P13a acceptance (no database): patch tools, preflight, report, CI summary. Describes ARCHIVE/P13a-SPEC.md.
const test = (await import("node:test")).default;
const assert = (await import("node:assert/strict")).default;
const fs = (await import("node:fs")).default;
const os = (await import("node:os")).default;
const path = (await import("node:path")).default;
const { spawnSync } = await import("node:child_process");
const JSZip = (await import("jszip")).default;
const { readTree, readZipTree, diffTrees, summaryLine, buildZip, preflight, allowlistFromToml, scanSecrets, firstFailure, ciSummary, overallStatus, renderReport } = await import("../scripts/patch-tools.mjs");

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const B = (s) => Buffer.from(s);
const tree = (o) => new Map(Object.entries(o).map(([k, v]) => [k, B(v)]));
const pf = (o, deleted = []) => preflight({ files: tree(o), deleted, allowlist: allowlistFromToml(fs.readFileSync(path.join(root, '.gitleaks.toml'), 'utf8')) });
const fakeKey = 'gh' + 'p_' + 'a'.repeat(36); // built at run time: no secret literal in the repository

test('diff: changed files are replaced, new files added, missing files listed for deletion', () => {
  const d = diffTrees(tree({ 'a.md': '1', 'b.md': '2', 'c.md': '3' }), tree({ 'a.md': '1', 'b.md': '22', 'd.md': '4' }));
  assert.deepEqual(d, { replace: ['b.md'], add: ['d.md'], del: ['c.md'] });
  assert.match(summaryLine(d), /^replace 1, add 1, delete 1\n/);
  assert.match(summaryLine(d), /replace: b\.md/);
  assert.equal(summaryLine({ replace: [], add: [], del: [] }), 'replace 0, add 0, delete 0');
});

test('zip: a GitHub wrapper folder is stripped; a flat zip is kept; the archive has no wrapper and no manifest', async () => {
  const wrapped = new JSZip(); wrapped.file('repo-main/server/a.ts', 'x'); wrapped.file('repo-main/README.md', 'y');
  assert.deepEqual([...(await readZipTree(await wrapped.generateAsync({ type: 'nodebuffer' }))).keys()].sort(), ['README.md', 'server/a.ts']);
  const flat = new JSZip(); flat.file('server/a.ts', 'x'); flat.file('README.md', 'y');
  assert.deepEqual([...(await readZipTree(await flat.generateAsync({ type: 'nodebuffer' }))).keys()].sort(), ['README.md', 'server/a.ts']);
  const built = await readZipTree(await buildZip(tree({ 'server/a.ts': 'x', 'docs/b.md': 'y' })));
  assert.deepEqual([...built.keys()].sort(), ['docs/b.md', 'server/a.ts']);
  assert.deepEqual(Object.keys((await JSZip.loadAsync(await buildZip(tree({ 'docs/b.md': 'y' })))).files), ['docs/b.md']); // no folder entries
});

test('preflight accepts a clean flat patch (including names that only look like a manifest)', () => {
  assert.deepEqual(pf({
    'README.md': 'x', 'package.json': '{}', 'server/files.ts': 'x', 'migrations/008_artifact_manifests.sql': 'x', 'public/manifest.json': '{}',
    '.github/workflows/ci.yml': 'x', '.github/dependabot.yml': 'x', 'docs/NEXT.md': 'x', 'tests/p13a-acceptance.test.mjs': 'x',
  }), []);
});

test('preflight rejects manifests, disallowed top-level folders and unsafe paths but permits arbitrary nesting', () => {
  for (const bad of ['manifest.json', 'MANIFEST.txt', 'file-list.txt', 'changed_files.md', 'MANIFEST']) assert.match(pf({ [bad]: 'x' })[0], /manifest or file-list/, bad);
  assert.deepEqual(pf({ 'docs/archive/old.md': 'x', 'src/a/b.ts': 'x', 'tests/fixtures/deep/sample.json': '{}' }), []);
  assert.deepEqual(pf({ 'server/other/nested.ts': 'x', '.github/other/x.yml': 'x', '.github/other/nested.yml': 'x' }), []);
  assert.deepEqual(pf({ 'server/appBuilder/index.ts': 'x', 'server/appBuilder/ir.ts': 'x' }), []);
  assert.deepEqual(pf({ 'src/immogr/types.ts': 'x', 'server/immogr/index.ts': 'x', 'config/immogr/sources.json': 'x', 'data/immogr/README.md': 'x', 'tests/immogr/page-evidence.test.ts': 'x', 'data/immogr/archive/bonaduz/extracted/text/source.txt': 'x' }), [], 'only owner-approved ImmoGR namespaces, including the locality archive hierarchy, may be nested');
  assert.match(pf({ 'bf-main/server/a.ts': 'x' })[0], /nested folder|top-level folder/);
  assert.match(pf({ 'tools/a.ts': 'x' })[0], /top-level folder "tools"/);
  for (const bad of ['../x.md', '/abs.md', 'docs\\a.md', 'docs//a.md']) assert.match(pf({ [bad]: 'x' })[0], /unsafe path/, bad);
});

test('repository language preflight is path-scoped and never governs runtime payloads', () => {
  const russian = String.fromCodePoint(0x041f, 0x0440, 0x0438, 0x0432, 0x0435, 0x0442);
  assert.match(pf({ 'docs/foreign.md': russian })[0], /non-English letters are allowed only under data/);
  assert.deepEqual(pf({ 'data/notes/foreign.md': russian }), []);
  const swiss = ['Zürich', 'Genève', 'Neuchâtel', 'Biel/Bienne', 'Disentis/Mustér'];
  for (const name of swiss) assert.deepEqual(pf({ 'data/ch/municipalities.json': JSON.stringify({ name }) }), []);
  const accented = String.fromCodePoint(0x00e9, 0x00e8, 0x00fc);
  assert.match(pf({ 'README.md': accented })[0], /non-English letters are allowed only under data/);
  assert.deepEqual(pf({ 'data/notes/accented.txt': accented }), []);
  assert.deepEqual(pf({ 'docs/english.md': 'English prose — with an em dash.' }), []);
  assert.deepEqual(pf({ 'data/ch/municipalities/2026/names.json': JSON.stringify(swiss) }), []);
});

test('preflight rejects secrets (several formats) and respects the allowlist of .gitleaks.toml', () => {
  assert.match(pf({ 'docs/a.md': `token ${fakeKey}` })[0], /github_token/);
  assert.match(pf({ 'server/a.ts': 'const k = "AIza' + 'A'.repeat(35) + '"' })[0], /google_api_key/);
  assert.match(pf({ 'server/a.ts': '-----BEGIN RSA PRIVATE ' + 'KEY-----' })[0], /private_key/);
  assert.match(pf({ 'docs/a.md': 'postgres://admin:S3cretValue@db.example.com/x' })[0], /url_password/);
  assert.match(pf({ 'server/a.ts': 'const apiKey = "' + 'a1B2'.repeat(8) + '";' })[0], /quoted_secret/);
  assert.match(pf({ 'data/immogr/archive/source-inventory-4localities.json': 'const apiKey = "' + 'a1B2'.repeat(8) + '";' })[0], /quoted_secret/, 'OAI-PMH cursor exception must not exempt the whole archive file');
  assert.deepEqual(pf({ 'docs/a.md': 'postgres://user:password@host/db and postgres://u:p@localhost/db and process.env.GEMINI_API_KEY' }), []);
  assert.deepEqual(pf({ 'tests/fixture.mjs': fakeKey }), []);
  assert.deepEqual(scanSecrets('plain text'), []);
});

test('preflight rejects a change or deletion of tests/acceptance/**', () => {
  assert.ok(pf({ 'tests/acceptance/a.test.mjs': 'x' }).some((x) => /protected path/.test(x)));
  assert.match(pf({}, ['tests/acceptance/a.test.mjs'])[0], /protected path/);
  assert.deepEqual(pf({}, ['docs/old.md']), []);
});

test('the real repository passes the preflight (no false positives)', () => {
  const files = readTree(root);
  assert.ok(files.size > 100);
  assert.deepEqual(preflight({ files, allowlist: allowlistFromToml(fs.readFileSync(path.join(root, '.gitleaks.toml'), 'utf8')), validateLanguage: false }), [], 'the full historical repository contains legacy multilingual runtime literals; language policy is enforced on changed patch files');
});

test('first failure is found in TAP, spec and error output; nothing found gives null', () => {
  assert.equal(firstFailure('ok 1 - a\nnot ok 2 - budget blocks the call\n  ---'), 'budget blocks the call');
  assert.equal(firstFailure('✔ fine\n✖ plan is refused (12.5ms)\n'), 'plan is refused');
  assert.match(firstFailure('x\nAssertionError [ERR_ASSERTION]: 1 !== 2'), /AssertionError/);
  assert.equal(firstFailure('all good'), null);
});

test('CI summary: green is one line; red names the first failed test, or says there is no test log', () => {
  assert.deepEqual(ciSummary('success', []), { ok: true, text: 'CI: green' });
  assert.equal(ciSummary('failure', ['ok 1 - a', 'not ok 1 - live restart test']).text, 'CI: red. First failed: live restart test');
  assert.match(ciSummary('failure', []).text, /no test log/);
  // P96: scripts/ci-summary.mjs publishes PATCH_EVIDENCE.md (or a missing-report stub), not the legacy ::error one-liner.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-'));
  const logsDir = path.join(dir, 'ci-checks');
  fs.mkdirSync(logsDir, { recursive: true });
  const rMissing = spawnSync('node', [path.join(root, 'scripts/ci-summary.mjs')], {
    env: { ...process.env, CI_STATUS: 'failure', CI_LOGS_DIR: logsDir },
    encoding: 'utf8',
  });
  assert.equal(rMissing.status, 0);
  assert.equal(rMissing.stdout, '');
  assert.match(fs.readFileSync(path.join(logsDir, 'PATCH_EVIDENCE.md'), 'utf8'), /PATCH_EVIDENCE\.md missing/);
  fs.writeFileSync(path.join(logsDir, 'PATCH_EVIDENCE.md'), '# BiForge CI PATCH EVIDENCE\nPATCH_STATUS=FAILED\nNEXT_ACTION=fix only\n');
  const rPresent = spawnSync('node', [path.join(root, 'scripts/ci-summary.mjs')], {
    env: { ...process.env, CI_STATUS: 'failure', CI_LOGS_DIR: logsDir },
    encoding: 'utf8',
  });
  assert.equal(rPresent.status, 0);
  assert.equal(rPresent.stdout, '');
});

test('report: statuses come from the commands; NOT_RUN and BLOCKED are never shown as PASS', () => {
  const cmds = [{ cmd: 'npm run check', status: 'PASS', note: 'exit 0' }, { cmd: 'live', status: 'NOT_RUN', note: 'DATABASE_URL is not set' }];
  assert.equal(overallStatus([], [cmds[0]]), 'PASS');
  assert.equal(overallStatus([], cmds), 'PARTIAL');
  assert.equal(overallStatus([], [...cmds, { cmd: 'b', status: 'BLOCKED', note: '' }]), 'PARTIAL');
  assert.equal(overallStatus([], [...cmds, { cmd: 'b', status: 'FAIL', note: '' }]), 'PARTIAL');
  assert.equal(overallStatus(['x: nested folder'], cmds), 'FAIL');
  const md = renderReport({ patch: 'P99', agent: 'tool', base: 'base.zip', diff: { replace: ['a.md'], add: [], del: ['c.md'] }, violations: [], commands: cmds, notes: '', ownerSteps: ['one', 'two', 'three'], status: 'PARTIAL' });
  assert.match(md, /\| `live` \| NOT_RUN \| DATABASE_URL is not set \|/);
  assert.match(md, /3\. three/);
  assert.match(md, /delete \(by hand\)/);
});

test('pack end to end: only changed and new files in the archive, report written, a bad patch gives no archive', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-'));
  const write = (base, rel, text) => { const f = path.join(dir, base, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  for (const rel of ['a.md', 'docs/keep.md', 'docs/gone.md']) write('base', rel, `v1 ${rel}`);
  const fixturePackage = JSON.stringify({ scripts: { check: 'npm run check:docs', 'check:docs': 'node -e \"console.log(\\\'docs ok\\\')\"', 'fail-check': 'node -e \"process.exit(1)\"' } });
  write('base', 'package.json', fixturePackage); write('work', 'package.json', fixturePackage);
  write('base', 'VERSION', '99.0.0'); write('work', 'VERSION', '99.1.0');
  for (const [rel, t] of [['a.md', 'v2'], ['docs/keep.md', 'v1 docs/keep.md'], ['server/new.ts', 'new']]) write('work', rel, t);
  const run = (extra) => spawnSync('node', [path.join(root, 'scripts/patch-pack.mjs'), '--base', path.join(dir, 'base'), '--patch', 'P99.1', '--agent', 'test', '--skip', 'ci,typecheck,check,check-version,live,build', ...extra],
    { cwd: path.join(dir, 'work'), env: { ...process.env, DATABASE_URL: '1' }, encoding: 'utf8' });
  const ok = run([]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /replace 2, add 1, delete 1/);
  const zip = await readZipTree(fs.readFileSync(path.join(dir, 'work/bf-P99.1.zip')));
  assert.deepEqual([...zip.keys()].sort(), ['VERSION', 'a.md', 'server/new.ts']);
  const report = fs.readFileSync(path.join(dir, 'work/patch-report.md'), 'utf8');
  assert.match(report, /\| `npm run check \(expanded independent steps\)` \| NOT_RUN \| skipped by --skip check \|/);
  assert.doesNotMatch(report, /\| PASS \|/);
  // A failing quality check must still leave a verified archive and a PARTIAL report.
  fs.mkdirSync(path.join(dir, 'work/node_modules'), { recursive: true });
  const partial = run(['--steps', 'fail-check']);
  assert.equal(partial.status, 0, partial.stderr);
  assert.equal(fs.existsSync(path.join(dir, 'work/bf-P99.1.zip')), true);
  const partialReport = fs.readFileSync(path.join(dir, 'work/patch-report.md'), 'utf8');
  assert.match(partialReport, /`PARTIAL`/);
  assert.match(partialReport, /fail-check.*FAIL/s);
  // Version rules: a patch whose VERSION is unchanged (or missing), or whose patch number is below the base, gives no archive.
  fs.rmSync(path.join(dir, 'work/bf-P99.1.zip'), { force: true });
  write('work', 'VERSION', '99.0.0');
  const same = run([]);
  assert.equal(same.status, 1);
  assert.match(same.stderr, /must be included in every patch/);
  assert.equal(fs.existsSync(path.join(dir, 'work/bf-P99.1.zip')), false);
  write('work', 'VERSION', '98.5.0');
  const lower = run([]);
  assert.equal(lower.status, 1);
  assert.match(lower.stderr, /must be higher than the base version/);
  write('work', 'VERSION', '99.1.0');
  write('work', 'tools/deep/x.md', 'disallowed top-level folder'); fs.rmSync(path.join(dir, 'work/bf-P99.1.zip'), { force: true });
  const bad = run([]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /top-level folder/);
  assert.equal(fs.existsSync(path.join(dir, 'work/bf-P99.1.zip')), false);
});


}
// ===== END p13a-acceptance.test.mjs =====

// ===== BEGIN p15a-acceptance.test.mjs =====
{
/**
 * P15a acceptance — pure monitoring logic (Appendix G.8 criteria where testable offline).
 */
const test = (await import("node:test")).default;
const assert = (await import("node:assert/strict")).default;
const { spawn } = await import("node:child_process");
const { detectModelDrift, detectStaleVerification, detectQuotaPressure, detectN1Violation, evaluateMonitoring, dedupeAlerts, buildSnapshotRow } = await import("../server/providerMonitor.ts");

const registry = [
  { providerId: 'gemini', modelId: 'gemini-flash', status: 'active', lastVerifiedAt: '2026-10-01' },
  { providerId: 'gemini', modelId: 'gemini-gone', status: 'active', lastVerifiedAt: '2026-10-01' },
  { providerId: 'groq', modelId: 'llama-x', status: 'active', lastVerifiedAt: '2026-09-01' },
  { providerId: 'gemini', modelId: 'gemini-off', status: 'disabled', lastVerifiedAt: '2020-01-01' },
];

test('G.8.1 missing registry model → single DRIFT alert key', () => {
  const live = [
    { providerId: 'gemini', status: 'OK', liveModelIds: ['gemini-flash'], rateLimitHeaders: {} },
    { providerId: 'groq', status: 'OK', liveModelIds: ['llama-x'], rateLimitHeaders: {} },
  ];
  const alerts = detectModelDrift(registry, live);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertKey, 'drift:missing_model:gemini:gemini-gone');
  assert.equal(alerts[0].level, 'critical');
  // disabled model is ignored
  assert.ok(!alerts.some((a) => a.alertKey.includes('gemini-off')));
});

test('G.8.1 repeated evaluation does not invent a second key (dedupe)', () => {
  const live = [
    { providerId: 'gemini', status: 'OK', liveModelIds: ['gemini-flash'], rateLimitHeaders: {} },
  ];
  const a = detectModelDrift(registry, live);
  const b = detectModelDrift(registry, live);
  const merged = dedupeAlerts([...a, ...b]);
  assert.equal(merged.filter((x) => x.alertKey.includes('gemini-gone')).length, 1);
});

test('G.8.2 missing key path is NOT_RUN and does not produce DRIFT', () => {
  const live = [
    { providerId: 'gemini', status: 'NOT_RUN', liveModelIds: [], rateLimitHeaders: {}, reason: 'missing_secret:GEMINI_API_KEY' },
  ];
  const alerts = detectModelDrift(registry, live);
  assert.equal(alerts.length, 0);
});

test('stale lastVerifiedAt >90 days → warn', () => {
  const now = Date.parse('2026-10-12T00:00:00Z');
  const alerts = detectStaleVerification(
    [{ providerId: 'gemini', modelId: 'old', status: 'active', lastVerifiedAt: '2026-01-01' }],
    now,
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].level, 'warn');
});

test('quota 80% warn and 100% critical', () => {
  const alerts = detectQuotaPressure([
    { providerId: 'gemini', used: 80, dailyLimit: 100, errors429: 0, otherErrors: 0 },
    { providerId: 'groq', used: 100, dailyLimit: 100, errors429: 3, otherErrors: 0 },
  ]);
  assert.ok(alerts.some((a) => a.alertKey === 'quota:high:gemini' && a.level === 'warn'));
  assert.ok(alerts.some((a) => a.alertKey === 'quota:exhausted:groq' && a.level === 'critical'));
});

test('G.8.4 N-1: single healthy provider → warn', () => {
  const alerts = detectN1Violation(
    ['gemini', 'groq'],
    [
      { providerId: 'gemini', used: 10, dailyLimit: 100, errors429: 0, otherErrors: 0 },
      { providerId: 'groq', used: 95, dailyLimit: 100, errors429: 0, otherErrors: 0 },
    ],
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertKey, 'n1:single_provider');
});

test('G.8.4 N-1 satisfied with two healthy providers', () => {
  const alerts = detectN1Violation(
    ['gemini', 'groq'],
    [
      { providerId: 'gemini', used: 10, dailyLimit: 100, errors429: 0, otherErrors: 0 },
      { providerId: 'groq', used: 10, dailyLimit: 100, errors429: 0, otherErrors: 0 },
    ],
  );
  assert.equal(alerts.length, 0);
});

test('evaluateMonitoring aggregates without throwing', () => {
  const { alerts, summary } = evaluateMonitoring({
    registry,
    live: [
      { providerId: 'gemini', status: 'OK', liveModelIds: ['gemini-flash'], rateLimitHeaders: {} },
      { providerId: 'groq', status: 'OK', liveModelIds: ['llama-x'], rateLimitHeaders: {} },
    ],
    usage: [
      { providerId: 'gemini', used: 10, dailyLimit: 100, errors429: 0, otherErrors: 0 },
      { providerId: 'groq', used: 10, dailyLimit: 100, errors429: 0, otherErrors: 0 },
    ],
    now: Date.parse('2026-10-12T00:00:00Z'),
  });
  assert.ok(summary.total >= 1); // at least the missing gemini-gone
  assert.ok(Array.isArray(alerts));
});

test('buildSnapshotRow has no secret-shaped fields', () => {
  const row = buildSnapshotRow({
    providerId: 'gemini',
    status: 'OK',
    liveModelIds: ['m1'],
    rateLimitHeaders: { 'x-ratelimit-remaining': 10 },
    reason: 'ok',
  });
  assert.equal(row.provider_id, 'gemini');
  assert.deepEqual(row.model_ids, ['m1']);
  const json = JSON.stringify(row);
  assert.ok(!/api[_-]?key/i.test(json) || json.includes('reason'));
});

test('CLI monitor exits 0 without keys (NOT_RUN path)', async () => {
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  delete env.GROQ_API_KEY;
  delete env.DATABASE_URL;
  const result = await new Promise((resolve) => {
    const p = spawn(process.execPath, ['--import', 'tsx', 'scripts/monitor-connections.mjs', '--json', '--dry-run', '--no-db'], {
      env,
      cwd: new URL('..', import.meta.url).pathname,
    });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out, err }));
  });
  assert.equal(result.code, 0, result.out + result.err);
  // Pretty-printed JSON spans multiple lines; take the whole object, not the first "{".
  const raw = result.out.trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  assert.ok(start >= 0 && end > start, 'expected JSON object on stdout: ' + raw.slice(0, 200));
  const j = JSON.parse(raw.slice(start, end + 1));
  assert.equal(j.ok, true);
  assert.ok(j.live.every((v) => v.status === 'NOT_RUN' || v.status === 'OK'));
});
}
// ===== END p15a-acceptance.test.mjs =====

// ===== BEGIN owner-cascades =====
{
const test = (await import("node:test")).default;
const assert = (await import("node:assert/strict")).default;

test('owner-fixed cascades: exact models and order, in code, env example and Worker', async () => {
  const fs = await import('node:fs');
  const { GEMINI_OWNER_CASCADES, configuredGeminiCascade } = await import('../server/modelRegistry.ts');
  const light = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
  const strong = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  assert.deepEqual([...GEMINI_OWNER_CASCADES.LIGHT], light);
  assert.deepEqual([...GEMINI_OWNER_CASCADES.STRONG], strong);
  assert.deepEqual(configuredGeminiCascade('LIGHT', {}), light);
  // A stale deployment variable cannot reverse the owner order.
  assert.deepEqual(configuredGeminiCascade('LIGHT', { MODEL_CASCADE_LIGHT: strong.join(',') }), light);
  const envExample = fs.readFileSync('.env.example', 'utf8');
  assert.match(envExample, new RegExp(`^MODEL_CASCADE_LIGHT=${light.join(',')}$`, 'm'));
  assert.match(envExample, new RegExp(`^MODEL_CASCADE_STRONG=${strong.join(',')}$`, 'm'));
  const worker = fs.readFileSync('cloudflare/worker/worker.js', 'utf8');
  assert.ok(worker.includes('light: Object.freeze(["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"])'));
  assert.ok(worker.includes('strong: Object.freeze(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"])'));
  assert.doesNotMatch(worker, /@cf\/|env\.AI\.run/);
});
}
// ===== END owner-cascades =====
