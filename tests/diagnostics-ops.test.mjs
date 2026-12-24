/**
 * Category: diagnostics / ops — All Logs archive, health commit, client-render ack.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('All Logs server builder and authenticated download route exist', () => {
  assert.ok(existsSync(path.join(root, 'server/allLogs.ts')));
  const allLogs = read('server/allLogs.ts');
  assert.match(allLogs, /buildAllLogsZip/);
  assert.match(allLogs, /REQUEST_INDEX/);
  assert.match(allLogs, /exchanges\.jsonl/);
  assert.match(allLogs, /conversations-full/);
  assert.ok(allLogs.includes('architect: logs.filter'));
  assert.ok(allLogs.includes('immogr: logs.filter'));
  assert.ok(allLogs.includes('diagnostic.log'));
  assert.ok(allLogs.includes('result.json'));
  assert.match(allLogs, /assistant\//);
  assert.match(allLogs, /MANIFEST\.sha256|manifest/);
  const server = read('server.ts');
  assert.ok(server.includes('/api/diagnostics/recent'));
  assert.ok(server.includes('recentApplicationLogs(500)'));
  assert.ok(server.includes('/api/diagnostics/all-logs'));
  assert.match(server, /buildAllLogsZip/);
});

test('client All Logs helper downloads a file and does not render log body', () => {
  const client = read('src/allLogs.ts');
  assert.match(client, /\/api\/diagnostics\/all-logs/);
  assert.match(client, /link\.download/);
  assert.doesNotMatch(client, /createPortal|innerHTML.*log/i);
});

test('buildCommit resolves platform env or build-stamp', () => {
  const src = read('server/projectDiagnostics.ts');
  assert.match(src, /resolvedBuildCommit|buildCommit/);
  assert.match(src, /build-stamp\.json|RENDER_GIT_COMMIT/);
  assert.doesNotMatch(src, /RAILWAY_GIT_COMMIT/);
});

test('Pages browser smoke verifies a real guest chat round-trip through the staging Worker', () => {
  const smoke = read('scripts/pages-browser-smoke.mjs');
  assert.match(smoke, /MOSAIC_SMOKE_PORT \|\| 5173/);
  assert.match(smoke, /\/api\/agent\/conversational/);
  assert.match(smoke, /X-Mosaic-Guest/);
  assert.match(smoke, /AbortSignal\.timeout\(60000\)/);
  assert.match(smoke, /liveChat\.reply\.trim\(\)\.length < 8/);
});

test('ImmoGR locality catalogue is client-safe and server compatibility path only re-exports it', () => {
  const page = read('src/GitHubRuntimePage.tsx');
  const serverEntry = read('server/immogr/localities.ts');
  const rules = JSON.parse(read('docs/architecture-boundary-rules.json'));
  assert.match(page, /from '\.\/immogr\/localities\.ts'/);
  assert.match(serverEntry, /export \* from '\.\.\/\.\.\/src\/immogr\/localities\.ts'/);
  assert.ok(rules.allowedExceptions.some((entry) => entry.from === 'server/immogr/localities.ts' && entry.to === 'src/immogr/localities.ts'));
});

test('P126.19 client-render route and simple_direct_exchange instrumentation exist', () => {
  const server = read('server.ts');
  assert.match(server, /\/api\/diagnostics\/client-render/);
  assert.match(server, /simple_direct_exchange/);
  assert.match(server, /userPreview/);
  const allLogs = read('server/allLogs.ts');
  assert.match(allLogs, /REQUEST_INDEX/);
  assert.match(allLogs, /simple_direct_exchange/);
  const screens = read('src/ConversationScreens.tsx');
  assert.match(screens, /ackClientRender/);
  assert.match(screens, /client-render/);
});

test('P126.19 safeDetails does not turn undefined into the string undefined', () => {
  const src = read('server/projectDiagnostics.ts');
  assert.match(src, /if \(value === undefined\) return undefined/);
  assert.match(src, /if \(item === undefined\) continue/);
});


test('ImmoFinder runtime, restore artifacts and diagnostic snapshots are absent', () => {
  const server = read('server.ts');
  const main = read('src/main.tsx');
  assert.doesNotMatch(server, /IMMOFINDER|immofinder/i);
  assert.doesNotMatch(main, /IMMOFINDER|immofinder/i);
  for (const legacyPath of ['server/immofinderRoutes.ts', 'server/immofinder', 'src/ImmoFinder.tsx', 'src/ImmoFinderSettings.tsx', 'config/immofinder.json']) {
    assert.equal(existsSync(path.join(root, legacyPath)), false, legacyPath + ' must be absent');
  }
  for (const workflow of ['immofinder-cron.yml', 'immofinder-diagnostics-poll.yml', 'immofinder-health.yml', 'restore-immofinder-routes.yml', 'ci-data-minimal.yml']) {
    assert.equal(existsSync(path.join(root, '.github/workflows', workflow)), false, workflow + ' must remain absent');
  }
  assert.doesNotMatch(read('server/allLogs.ts'), /exportRepairSnapshot|immofinder\/listings/);
});


test('ImmoGR diagnostics stay in machine-readable run data, not the user interface', () => {
  const page = read('src/ImmoGR.tsx');
  const engine = read('server/immogr/index.ts');
  const diagnostics = read('server/immogr/run-diagnostics.ts');
  assert.doesNotMatch(page, /Экспортировать отчёт JSON/);
  assert.doesNotMatch(page, /Отчёт о поиске по источникам/);
  assert.doesNotMatch(page, /report\.observations/);
  assert.match(engine, /externalSearchProvidersInvoked: false/);
  assert.match(engine, /LOCALITY_HISTORICAL_ARCHIVE/);
  assert.match(engine, /RETIRED_EXTERNAL_DISCOVERY/);
  assert.match(diagnostics, /diagnostic\.log/);
  assert.match(diagnostics, /result\.json/);
});

test('Google service-account JSON is classified as secret in diagnostics', () => {
  const config = read('server/diagnosticsConfig.ts');
  const redaction = read('server/redact.ts');
  assert.match(config, /SERVICE_ACCOUNT/);
  assert.match(redaction, /GOOGLE_SERVICE_ACCOUNT_JSON/);
  assert.match(redaction, /CREDENTIALS_JSON/);
});

test('migration health check and runner use the same complete active migration inventory', () => {
  const diagnostics = read('server/projectDiagnostics.ts');
  const runner = read('scripts/migrate.mjs');
  assert.match(diagnostics, /const activeOnDisk = onDisk;/);
  assert.match(diagnostics, /const pending = activeOnDisk\.filter/);
  assert.match(runner, /const files = allFiles;/);
  assert.doesNotMatch(diagnostics + runner, /isRetiredImmoFinderMigration|archived ImmoFinder excluded/i);
  const migrations = readdirSync(path.join(root, 'migrations'));
  assert.equal(migrations.some((name) => /immofinder/i.test(name)), false);
});


test('Railway deployment configuration and runtime hooks stay retired', () => {
  assert.equal(existsSync(path.join(root, 'railway.toml')), false);
  assert.equal(existsSync(path.join(root, 'nixpacks.toml')), false);
  for (const file of ['server.ts', 'server/projectDiagnostics.ts', 'server/healthRoutes.ts', 'scripts/write-build-stamp.mjs', '.env.example']) {
    assert.doesNotMatch(read(file), /RAILWAY_|Railway|railway\\.app/i, file);
  }
});

test('Provider-free CI, independently scheduled ImmoGR writers and liveness-only Render KeepAlive are configured', () => {
  const workflowDir = path.join(root, '.github/workflows');
  const workflowFiles = readdirSync(workflowDir).filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'));
  assert.ok(workflowFiles.includes('core-ci.yml'), 'minimal Core CI must exist');
  for (const name of workflowFiles) {
    const source = readFileSync(path.join(workflowDir, name), 'utf8');
    const lines = source.split(String.fromCharCode(10));
    const onIndex = lines.findIndex((line) => line.trim() === 'on:');
    assert.notEqual(onIndex, -1, name + ' must declare workflow triggers');
    const events = [];
    for (let i = onIndex + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.trim() && line.charAt(0) !== ' ' && line.charAt(0) !== String.fromCharCode(9)) break;
      const match = line.match(new RegExp('^  ([A-Za-z0-9_-]+):$'));
      if (match) events.push(match[1]);
    }
    if (name === 'core-ci.yml') {
      assert.deepEqual(events, ['push', 'workflow_dispatch', 'workflow_run']);
      assert.ok(source.includes('branches: [main]'));
      assert.match(source, /npm run product-lab/);
      assert.match(source, /PGlite migration and pool-adapter compatibility/);
      assert.match(source, /smoke:immogr:source-first/);
      assert.doesNotMatch(source, /npm run test:core|npm run typecheck|npm run build/, 'full verification DAG owns shared tests, typecheck and build');
      assert.ok(!source.includes('SERPER_API_KEY') && !source.includes('GEMINI_API_KEY') && !source.includes('/api/immogr/search'));
    } else if (name === 'immogr-archive.yml') {
      assert.deepEqual(events, ['push', 'workflow_dispatch']);
      assert.ok(source.includes('branches: [main]'));
      assert.ok(source.includes("'server/immogr/**'"));
      assert.ok(source.includes("'tests/immogr-archive-collector.test.mjs'"));
      assert.doesNotMatch(source, /SERPER_API_KEY|GEMINI_API_KEY|\/api\/immogr\/search/);
    } else if (name === 'immogr-self-test.yml') {
      assert.deepEqual(events, ['workflow_dispatch', 'push', 'schedule']);
      assert.ok(source.includes("'server/immogr/**'"));
      assert.ok(source.includes("'tests/immogr-archive-collector.test.mjs'"));
    } else if (name === 'immogr-archive-collector.yml') {
      // GitHub Actions owns source collection; Render KeepAlive only pings /health.
      assert.deepEqual(events, ['push', 'workflow_dispatch', 'schedule']);
      assert.ok(source.includes("'.github/workflows/immogr-archive-collector.yml'"));
      assert.match(source, /cron: '1,6,11,16,21,26,31,36,41,46,51,56 \* \* \* \*'/);
      assert.match(source, /queue: max/);
      assert.match(source, /contents: read/);
      assert.match(source, /secrets\.ECOOORG_DATA_TOKEN/);
      assert.match(source, /IMMOGR_GITHUB_REPOSITORY: ecooorg\/Mosaic-data/);
      assert.doesNotMatch(source, /npm run immogr:export-cards|data\/immogr-properties-compact\.html|git push origin HEAD:main/);
      const collectorRoutes = readFileSync(path.join(root, 'server/immogr/index.ts'), 'utf8');
      assert.doesNotMatch(collectorRoutes, /dispatchArchiveScheduledWorkflow/);
      const server = readFileSync(path.join(root, 'server.ts'), 'utf8');
      assert.match(server, /startKeepAlive\(\)/);
      assert.doesNotMatch(server, /onScheduledVisit/);
      const keepAlive = readFileSync(path.join(root, 'server/keepAlive.ts'), 'utf8');
      assert.match(keepAlive, /MAX_GAP_MS = 12 \* 60_000/);
      assert.match(keepAlive, /liveness only/);
    } else if (name === 'immogr-archive-processing.yml') {
      // Property extraction has its own ten-minute schedule and retains manual reprocessing.
      assert.deepEqual(events, ['push', 'workflow_dispatch', 'schedule']);
      assert.ok(source.includes('repository: ecooorg/Mosaic-data'));
      assert.ok(source.includes('path: private-data'));
      assert.match(source, /IMMOGR_GITHUB_REPOSITORY: ecooorg\/Mosaic-data/);
      assert.match(source, /cron: '4,14,24,34,44,54 \* \* \* \*'/);
      assert.ok(source.includes('node --import tsx scripts/immogr-archive-process.mjs'));
      assert.match(source, /queue: max/);
      assert.match(source, /contents: read/);
      assert.match(source, /secrets\.ECOOORG_DATA_TOKEN/);
      assert.match(source, /rsync -a --delete data\//);
      assert.match(source, /git -C private-data push origin HEAD:main/);
    } else if (name === 'immogr-compact-render.yml') {
      assert.deepEqual(events, ['push', 'workflow_dispatch']);
      assert.ok(source.includes('branches: [main]'));
      assert.ok(source.includes('repository: ecooorg/Mosaic-data'));
      assert.match(source, /npm run immogr:export-cards/);
      assert.match(source, /group: immogr-private-data-writer/);
      assert.match(source, /queue: max/);
      assert.match(source, /git -C private-data push origin HEAD:main/);
    } else if (name === 'immogr-gwr-enrichment.yml') {
      assert.deepEqual(events, ['workflow_dispatch', 'schedule', 'push'], 'official public GWR enrichment is scheduled and updates only its data snapshot');
      assert.match(source, /contents: read/);
      assert.match(source, /secrets\.ECOOORG_DATA_TOKEN/);
      assert.ok(source.includes("'scripts/immogr-gwr-enrichment.py'"));
      assert.match(source, /private-data\/data/);
      assert.match(source, /git -C private-data push origin HEAD:main/);
    } else if (name === 'immogr-manual-zip-import.yml') {
      assert.deepEqual(events, ['workflow_dispatch']);
      assert.match(source, /actions: write/);
      assert.match(source, /gh workflow run immogr-archive-processing\.yml/);
      assert.doesNotMatch(source, /git add data\/immogr|git push/);
    } else if (name === 'pages.yml') {
      assert.deepEqual(events, ['push', 'pull_request', 'workflow_dispatch']);
      assert.ok(!events.includes('schedule'), 'static Pages publishing is event-driven');
      assert.ok(source.includes('paths-ignore:'));
      assert.ok(source.includes("- '**/*.md'"));
      assert.ok(source.includes("- 'docs/**'"));
      assert.ok(source.includes("- 'server/**'"));
      assert.ok(source.includes("- 'cloudflare/**'"));
      assert.ok(source.includes("- 'migrations/**'"));
      assert.ok(source.includes("- 'tests/**'"));
      assert.ok(source.includes("- '.github/workflows/**'"));
      assert.ok(source.includes('cancel-in-progress: true'), 'superseded Pages builds are cancelled');
      assert.ok(source.includes('group: mosaic-pages-${{ github.ref }}'));
      assert.ok(source.includes("github.event_name != 'pull_request'"));
      assert.doesNotMatch(source, /MOSAIC_PAGES_DEPLOY_ENABLED/);
      assert.match(source, /VITE_BASE_PATH: \/Mosaic\//);
      assert.match(source, /VITE_GITHUB_ONLY_MODE: 'true'/);
      assert.match(source, /actions\/upload-pages-artifact@/);
      assert.match(source, /actions\/deploy-pages@/);
    } else if (name === 'deploy-github-auth-broker.yml') {
      assert.deepEqual(events, ['workflow_dispatch', 'push']);
      assert.ok(source.includes('branches: [main]'));
      assert.ok(source.includes("'src/platform/githubAuthBrokerWorker.ts'"));
      assert.ok(source.includes("'src/platform/github-auth-broker.wrangler.toml'"));
      assert.match(source, /APP_CLIENT_SECRET/);
      assert.ok(source.includes('secrets.APP_CLIENT_ID'));
      assert.doesNotMatch(source, /MOSAIC_CLOUDFLARE_DEPLOY_ENABLED/);
      assert.match(source, /CLOUDFLARE_API_TOKEN/);
    } else if (name === 'deploy-worker-staging.yml') {
      assert.deepEqual(events, ['workflow_dispatch', 'push']);
      assert.ok(source.includes('branches: [main]'));
      assert.ok(source.includes("'cloudflare/worker/**'"));
      assert.match(source, /secrets\.GEMINI_API_KEY/);
      assert.match(source, /secrets\.CLOUDFLARE_API_TOKEN/);
    } else if (name === 'ci.yml') {
      assert.deepEqual(events, ['push', 'schedule', 'workflow_dispatch']);
      assert.ok(source.includes('branches: [main]'));
      assert.ok(source.includes("cron: '23 3 * * *'"));
      assert.match(source, /Verification DAG/);
      assert.ok(source.includes('Evidence gate (fail closed)'));
    } else if (name === 'cloudflare-diagnostics-ci.yml') {
      assert.deepEqual(events, ['push', 'pull_request']);
      assert.ok(source.includes('branches: [main]'));
      assert.match(source, /tests\/cloudflare-runtime-diagnostics\.test\.mjs/);
      assert.match(source, /node --import tsx --test --test-timeout=60000 tests\/cloudflare-runtime-diagnostics\.test\.mjs/);
    } else if (name === 'product-lab-live.yml') {
      assert.deepEqual(events, ['workflow_dispatch', 'workflow_run', 'schedule']);
      assert.match(source, /cron: '30 4 \* \* 1'/);
      assert.match(source, /id-token: write/);
      assert.doesNotMatch(source, /PRODUCT_LAB_SESSION_TOKEN/);
      assert.match(source, /PRODUCT_LAB_GUEST/);
      assert.match(source, /actions: read/);
    } else if (name === 'codeql.yml') {
      // public repository: the scan costs no Actions minutes; code pushes only, never Markdown-only changes
      assert.deepEqual(events, ['push', 'workflow_dispatch']);
      assert.ok(source.includes('branches: [main]'));
      assert.doesNotMatch(source, /\*\*\.md/);
    } else if (name === 'archive-workflow-logs.yml') {
      // Core C2: run logs are copied to the private data repository a few times a day.
      assert.deepEqual(events, ['push', 'schedule', 'workflow_dispatch']);
      assert.ok(source.includes('group: mosaic-log-archive'));
      assert.match(source, /actions: read/);
    } else if (name === 'publish-agents.yml') {
      // AGENTS.md of Mosaic-data is generated from config/agents/ of this repository.
      assert.deepEqual(events, ['push', 'workflow_dispatch']);
      assert.ok(source.includes('branches: [main]'));
      assert.match(source, /agents-publish\.mjs --data/);
    } else if (name === 'data-backup.yml') {
      assert.deepEqual(events, ['schedule', 'workflow_dispatch']);
      assert.ok(source.includes('immogr-private-data-writer'));
    } else if (name === 'immogr-candidates-export.yml') {
      // one short job a day (about a minute): the owner wants the candidates file kept current without a manual run
      assert.deepEqual(events, ['schedule', 'workflow_dispatch']);
      assert.ok(source.includes('immogr-private-data-writer'));
    } else assert.deepEqual(events, ['workflow_dispatch'], name + ' must remain manual-only');
  }
});


test('diagnostics-only changes do not trigger live Product Lab', () => {
  const workflow = read('.github/workflows/product-lab-live.yml');
  assert.ok(!workflow.includes('tests/diagnostics-ops.test.mjs'));
  assert.ok(!workflow.includes('.github/workflows/product-lab-live.yml'));
});


test('production entry bundle stays within its size budget', () => {
  const pkg = JSON.parse(read('package.json'));
  const script = read('scripts/check-bundle-budget.mjs');
  assert.ok(pkg.scripts.build.includes('check-bundle-budget.mjs'));
  assert.ok(script.includes('ENTRY_MAX_BYTES = 500 * 1024'));
  assert.ok(script.includes('ENTRY_MAX_GZIP_BYTES = 160 * 1024'));
  assert.ok(script.includes("/^index-[A-Za-z0-9_-]+\\.js$/"));
});


test('All Logs is loaded only when requested', () => {
  for (const path of ['src/TopBar.tsx', 'src/ProjectMode.tsx']) {
    const source = read(path);
    assert.ok(!source.includes("import { downloadAllLogs } from './allLogs.ts'"));
    assert.ok(source.includes("import('./allLogs.ts')"));
  }
});


test('log archive keeps failures in full, compacts successes and moves its cursor', () => {
  const code = `
import importlib.util, io, json, sys, tempfile, zipfile, gzip, pathlib, datetime as dt
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('a', sys.argv[1]); a = importlib.util.module_from_spec(spec); spec.loader.exec_module(a)
def run(i, c): return {'id': i, 'status': 'completed', 'conclusion': c, 'created_at': '2026-01-01T0%d:00:00Z' % i, 'path': '.github/workflows/x.yml', 'name': 'x'}
z = io.BytesIO()
with zipfile.ZipFile(z, 'w') as f: f.writestr('0_job.txt', '2026-01-01T00:00:00.0Z detail line\\n')
def api(p): return z.getvalue() if p.endswith('/logs') else json.dumps({'total_count': 3, 'workflow_runs': [run(1, 'failure'), run(2, 'success'), run(3, 'cancelled')]}).encode()
root = pathlib.Path(tempfile.mkdtemp()); ar = a.Archive(root); now = dt.datetime(2026, 1, 1, 5, tzinfo=dt.timezone.utc)
a.run_pass(ar, 'o/r', api, now, 10, 1, 1e18); ar.save()
files = {p.name.split('.')[-2]: gzip.decompress(p.read_bytes()).decode() for p in root.rglob('*.gz')}
print(json.dumps([sorted(files), 'detail line' in files['log'], 'detail line' in files['summary'], ar.state['cursor']]))
`;
  const out = spawnSync('python3', ['-c', code, path.join(root, 'scripts/archive-workflow-logs.py')], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(JSON.parse(out.stdout), [['header', 'log', 'summary'], true, false, '2026-01-01T05:00:00Z']);
});
