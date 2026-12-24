/**
 * Category: governance — version/patch identity, Navigator protocol, workflow pins, test layout.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('VERSION is the single version source in SemVer form and no manifest repeats it', async () => {
  const { versionErrors, duplicateVersions } = await import('../scripts/check-version.mjs');
  assert.deepEqual(versionErrors(read('VERSION').trim()), []);
  assert.deepEqual(duplicateVersions({ pkg, lock: JSON.parse(read('package-lock.json')) }), []);
  for (const bad of ['133.155', '01.2.3', '1.2.3-rc.1', 'v1.2.3']) assert.equal(versionErrors(bad).length, 1, bad);
  assert.deepEqual(duplicateVersions({ pkg: { version: '1.0.0' }, lock: { packages: { '': { version: '1.0.0' } } } }), ['package.json', 'package-lock.json']);
  assert.match(read('vite.config.ts'), /__APP_VERSION__: JSON\.stringify\(appVersion\)/);
});

test('test layout: only approved category files under tests/ (no per-patch pNNN files)', () => {
  const files = readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.mjs') || f.endsWith('.ts'));
  const forbidden = files.filter((f) => /^p\d{2,3}/i.test(f) || /-p\d{2,3}/i.test(f) || /^c\d{3}-/i.test(f));
  assert.deepEqual(forbidden, [], `per-patch test files are forbidden: ${forbidden.join(', ')}`);
  const required = [
    'agents-contract.test.mjs',
    'governance-repo.test.mjs',
    'providers-models.test.mjs',
    'cloudflare-api.test.mjs',
    'diagnostics-ops.test.mjs',
    'security-redact.test.mjs',
  ];
  for (const f of required) {
    assert.ok(files.includes(f), `missing category suite ${f}`);
  }
});

test('npm scripts do not add per-patch test:pNNN entry points', () => {
  const bad = Object.keys(pkg.scripts || {}).filter((k) => /^test:p\d+/i.test(k) || k === 'test:architect-lab');
  assert.deepEqual(bad, [], `remove per-patch scripts: ${bad.join(', ')}`);
  assert.ok(pkg.scripts['test:core'], 'test:core required');
  assert.match(pkg.scripts['test:core'], /agents-contract/);
});

test('AGENTS.md binds test category rule and hard gates', () => {
  const agents = read('AGENTS.md');
  assert.match(agents, /Repository workflow/);
  assert.match(agents, /category suite|TEST_MAP|per-patch/i);
});

test('repository language policy is separate from multilingual runtime data', () => {
  const agents = read('AGENTS.md');
  const lint = read('scripts/lint-copy.mjs');
  assert.match(agents, /newly added\/modified source code/);
  assert.match(agents, /Runtime text may use any language/);
  assert.match(agents, /Preserve original spelling, diacritics/);
  assert.match(agents, /Files under the repository-level `data\//);
  assert.match(lint, /rel\.startsWith\('data\/'\)/);
});

test('TEST_MAP.md exists and lists category suites', () => {
  assert.ok(existsSync(path.join(root, 'docs/TEST_MAP.md')));
  const map = read('docs/TEST_MAP.md');
  assert.match(map, /agents-contract/);
  assert.match(map, /providers-models/);
  assert.match(map, /diagnostics-ops/);
});

test('workflow action pins suite enforces immutable SHAs', () => {
  const pins = read('tests/governance-workflow-pins.test.mjs');
  assert.match(pins, /pinned to a full immutable commit SHA/);
  assert.match(pins, /actions\/checkout/);
});

test('docs layout: only allowlisted prose and machine JSON under docs/', () => {
  const docsDir = path.join(root, 'docs');
  assert.ok(existsSync(docsDir), 'docs/ must exist');
  const allowProse = new Set([
    'ARCHITECTURE.md', 'API_CONTRACTS.md', 'TESTING_AND_ACCEPTANCE.md',
    'USER_VALUE_EVALUATION.md', 'OPERATIONS_AND_RELEASES.md', 'DOCUMENTATION_HIERARCHY.md',
    'DATA_AND_ARTIFACTS.md', 'DECISIONS.md', 'TEST_MAP.md', 'MODEL_REGISTRY.md', 'VIX-CONCEPT.md', 'EXPERIMENTS.md', 'BIFORGE Perestroika.md',
    'IMMOGR_MISSION_AND_METHOD.md', 'IMMOGR_PRODUCT_SPECIFICATION.md', 'IMMOGR_ARCHITECTURE.md', 'IMMOGR_SOURCE_REGISTRY.md', 'IMMOGR_DATA_MODEL.md',
    'CLOUDFLARE_GITHUB_ARCHITECTURE.md', 'CURRENT_STATE.md', 'GITHUB_AUTH_BROKER.md', 'GITHUB_PAGES.md', 'INFRASTRUCTURE_SETUP.md', 'IMMOGR_QUALITY_STANDARD.md', 'IMMOGR_PROPERTY_LEVEL_ENRICHMENT.md', 'IMMOGR_CONTACT_DISCOVERY.md', 'IMMOGR_ACCEPTANCE_CRITERIA.md', 'IMMOGR_DECISIONS.md', 'AGENTS_IMMOGR.md', 'IMMOGR_KNOWLEDGE_EXTRACTION.md', 'IMMOGR_ROADMAP.md', 'IMMOGR_PRINT_SOURCE_INTELLIGENCE.md',
  ]);
  const names = readdirSync(docsDir);
  const nested = names.filter((n) => {
    try { return statSync(path.join(docsDir, n)).isDirectory(); } catch { return false; }
  });
  assert.deepEqual(nested, [], `docs/ must not contain nested folders: ${nested.join(', ')}`);
  const prose = names.filter((n) => n.endsWith('.md'));
  const badProse = prose.filter((n) => !allowProse.has(n));
  assert.deepEqual(badProse, [], `docs/ prose not on allowlist: ${badProse.join(', ')}`);
  const cycleLike = prose.filter((n) => /^C\d{3}_/i.test(n) || /AUDIT-REPORT|DIAGNOSTIC_REPORT|REMEDIATION|web-search-analysis/i.test(n));
  assert.deepEqual(cycleLike, [], `cycle/audit report markdown forbidden under docs/: ${cycleLike.join(', ')}`);
  const other = names.filter((n) => !n.endsWith('.md') && !n.endsWith('.json') && n !== 'dialogue.zip');
  assert.deepEqual(other, [], `docs/ only .md, .json and the owner-supplied dialogue.zip archive allowed: ${other.join(', ')}`);
  for (const req of ['ARCHITECTURE.md', 'TEST_MAP.md', 'MODEL_REGISTRY.md', 'DECISIONS.md', 'DOCUMENTATION_HIERARCHY.md']) {
    assert.ok(prose.includes(req), `missing canonical prose ${req}`);
  }
});

test('AGENTS.md files are generated from config/agents/ with one Shared Core', async () => {
  const { render } = await import('../scripts/agents-publish.mjs');
  assert.equal(read('AGENTS.md'), render('Mosaic'));
  assert.ok(render('Mosaic-data').includes(read('config/agents/core.md')));
});

test('AGENTS.md binds documentation layout rule', () => {
  const agents = read('AGENTS.md');
  assert.match(agents, /nested folders under/);
  assert.match(agents, /MODEL_REGISTRY/);
  assert.match(agents, /open only on explicit Owner request|VIX-CONCEPT/);
  assert.match(agents, /Fast-track — small, obvious, low-risk tasks/);
  assert.match(agents, /ZIP archives are prohibited unless the Owner explicitly requests one because GitHub API access is unavailable/);
  assert.match(agents, /The Owner may work in \*\*Navigator mode\*\*/);
});

test('scripts layout: no per-patch tools; integrity allowlist present', () => {
  const dir = path.join(root, 'scripts');
  const names = readdirSync(dir);
  const patchLike = names.filter((n) => /^p\d{2,3}/i.test(n) || /-p\d{2,3}/i.test(n) || /p108|p93-7|architect-dual-compare/i.test(n));
  assert.deepEqual(patchLike, [], `per-patch or retired lab scripts forbidden: ${patchLike.join(', ')}`);
  assert.ok(names.includes('scripts-integrity.mjs'), 'scripts-integrity.mjs required');
  assert.ok(names.includes('run-dag.mjs') && names.includes('docs-integrity.mjs'));
  const agents = read('AGENTS.md');
  assert.match(agents, /Scripts layout/);
});

test('package.json has no no-op retired test:* scripts; DAG ids match real scripts', () => {
  const scripts = pkg.scripts || {};
  const noop = Object.entries(scripts).filter(([k, v]) =>
    /^test:/.test(k) && /retired|folded|NOT_RUN|console\.log\(|echo "/.test(String(v)) && /exit 0/.test(String(v))
  ).map(([k]) => k);
  assert.deepEqual(noop, [], `remove no-op test scripts: ${noop.join(', ')}`);
  assert.ok(!scripts['architect:dual-compare'], 'architect:dual-compare must not remain');
  const manifest = JSON.parse(read('docs/verification-manifest.json'));
  const ids = (manifest.checks || []).map((c) => c.id);
  for (const dead of ['test:files', 'test:pipeline', 'test:workspace', 'test:database', 'test:web', 'test:turn', 'test:gates', 'test:integrations', 'test:compact-ci-artifacts', 'test:database:live', 'test:bx06:api', 'test:carousel-unit-retired-placeholder']) {
    assert.ok(!ids.includes(dead), `manifest must not list ${dead}`);
  }
  for (const live of ['test:core', 'test:models', 'docs-integrity', 'build']) {
    assert.ok(ids.includes(live), `manifest missing ${live}`);
  }
});

test('documentation hierarchy and ImmoGR module invariants are explicit', () => {
  const agents = read('AGENTS.md');
  const moduleAgents = read('docs/AGENTS_IMMOGR.md');
  const hierarchy = read('docs/DOCUMENTATION_HIERARCHY.md');
  assert.ok(existsSync(path.join(root, 'docs/AGENTS_IMMOGR.md')));
  assert.match(agents, /exactly three user-facing agents/i);
  assert.match(agents, /ImmoGR is a product module/i);
  assert.match(hierarchy, /Canonical subject map/);
  assert.match(moduleAgents, /Explicit task-mode matrix/);
  assert.match(moduleAgents, /propertyId/);
  assert.match(moduleAgents, /propertyId.*distinct cards/);
  assert.match(moduleAgents, /Manual public-web enrichment/);
  assert.doesNotMatch(agents, /IMMOGR_SOURCE_FIRST/);
});

test('config has single model-sources.json (no yaml twin)', () => {
  assert.ok(existsSync(path.join(root, 'config/model-sources.json')));
  assert.ok(!existsSync(path.join(root, 'config/model-sources.yaml')));
  assert.ok(!existsSync(path.join(root, 'config/model-sources.yml')));
});

test('workflow preflight is read-only and never rewrites verification tests', () => {
  const preflight = read('scripts/workflow-preflight.mjs');
  assert.doesNotMatch(preflight, /restore-verify-test|immofinder-verify\.test\.mjs/);
  assert.equal((preflight.match(/writeFileSync\(/g) || []).length, 1,
    'preflight may write only its diagnostic log');
  assert.match(preflight, /writeFileSync\(path\.join\(logDir, '00-preflight\.log'/);
});


test('direct-to-main product patch policy is binding', () => {
 const agents = read('AGENTS.md');
 const moduleAgents = read('docs/AGENTS_IMMOGR.md');
 assert.match(agents, /Develop directly on GitHub `main`/);
 assert.match(agents, /do not create branches, forks, pull requests or draft PRs/i);
 assert.match(agents, /SemVer 2\.0\.0/);
 assert.match(agents, /Every product change raises the version/);
 assert.match(agents, /no CHANGELOG file is maintained/);
 assert.match(moduleAgents, /Commit ImmoGR product changes directly to GitHub `main`/);
});

test('The published page restricts scripts and connections and can receive the Drive client ID', async () => {
  const { readFileSync } = await import('node:fs');
  const config = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
  assert.match(config, /Content-Security-Policy/);
  assert.match(config, /"object-src 'none'"/);
  assert.doesNotMatch(config, /'unsafe-eval'|script-src[^\n]*'unsafe-inline'/);
  const pages = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(pages, /VITE_GOOGLE_CLIENT_ID: \$\{\{ vars\.GOOGLE_CLIENT_ID \}\}/);
});


test('PWA manifest resolves correctly from a subpath deployment', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(manifest.icons.every((icon) => icon.src.startsWith('./')));
  assert.match(read('index.html'), /href="%BASE_URL%manifest\.webmanifest"/);
});

test('broker deployment runs when package-lock.json changes', () => {
  assert.match(read('.github/workflows/deploy-github-auth-broker.yml'), /- 'package-lock\.json'/);
});


test('Pages builds are event-driven and superseded builds are cancelled', () => {
  const workflow = read('.github/workflows/pages.yml');
  assert.doesNotMatch(workflow, /^  schedule:/m, 'static app publishing does not need periodic rebuilds');
  assert.ok(workflow.includes('cancel-in-progress: true'));
  assert.ok(workflow.includes('group: mosaic-pages-${{ github.ref }}'));
});

test('AGENTS.md carries the unchanged Shared Core and the required structure', () => {
  const out = execFileSync(process.execPath, ['.github/scripts/agents-core-check.mjs', 'AGENTS.md'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /Shared Core v\d+ intact/);
  const agents = read('AGENTS.md');
  assert.match(agents, /^## Project rules/m);
  assert.match(agents, /original\s+external source material/);
});

test('every test suite is run by an npm script or a workflow', () => {
  const workflows = path.join(root, '.github/workflows');
  const commands = Object.values(pkg.scripts).join(' ') + readdirSync(workflows).map((name) => readFileSync(path.join(workflows, name), 'utf8')).join(' ');
  const idle = readdirSync(path.join(root, 'tests')).filter((name) => name.endsWith('.test.mjs') && !commands.includes('tests/' + name));
  assert.deepEqual(idle, [], `suites that never run: ${idle.join(', ')}`);
});
