/**
 * Category: agents — ModeMenu, routes, isolation of Simple / Expert / Project.
 * Add new agent UI/route contracts here (do not create per-patch files).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('ModeMenu exposes three agents with stable internal keys Simple | Expert | Project', () => {
  const menu = read('src/ModeMenu.tsx');
  assert.match(menu, /export type AppMode = 'Simple' \| 'Expert' \| 'Project'/);
  assert.match(menu, /mode: 'Simple'/);
  assert.match(menu, /mode: 'Expert'/);
  assert.match(menu, /mode: 'Project'/);
  assert.match(menu, /data-testid="mode-menu-button"/);
  assert.match(menu, /data-testid=\{`mode-item-\$\{it\.mode\.toLowerCase\(\)\}`\}/);
});

test('User-facing labels are Simple, Expert, Project (not Conversational / Architect)', () => {
  const menu = read('src/ModeMenu.tsx');
  const app = read('src/App.tsx');
  assert.match(menu, /label: 'Simple'/);
  assert.match(menu, /label: 'Expert'/);
  assert.match(menu, /label: 'Project'/);
  assert.doesNotMatch(menu, /label: 'Conversational'/);
  assert.doesNotMatch(menu, /label: 'Architect'/);
  assert.match(app, /<h2>Simple<\/h2>/);
  assert.match(app, /<h2>Expert<\/h2>/);
  assert.match(app, /<h2>Project<\/h2>/);
});

test('Pages root opens the full Mosaic app; runtime preview is isolated and OAuth callback returns to Mosaic', () => {
  const main = read('src/main.tsx');
  assert.ok(main.includes("const isRuntime = path === '/runtime';"));
  assert.ok(!main.includes("path === '/auth/callback'"));
  assert.ok(!main.includes("path === '/' || path === '/runtime'"));
  assert.ok(main.includes('const Root = isRuntime ? RuntimeRoot : isImmoGR ? ImmoGRRoot : isProject ? ProjectRoot : App;'));
  const app = read('src/App.tsx');
  assert.ok(app.includes('createGitHubAppAuth'));
  assert.ok(app.includes('completeLogin(window.location.search)'));
  for (const id of ['start-mode-simple','start-mode-expert','start-mode-project','start-immogr']) assert.ok(app.includes(id), id + ' workspace entry must exist');
});

test('Project opens on dedicated routes; main entry has no Architectural Test Lab', () => {
  const main = read('src/main.tsx');
  const app = read('src/App.tsx');
  assert.match(main, /'\/project'/);
  assert.match(main, /ProjectMode/);
  assert.doesNotMatch(main, /path === '\/architect-lab'|isArchitectLab|ArchitectLab/);
  assert.ok(!existsSync(path.join(root, 'src/ArchitectLab.tsx')), 'ArchitectLab.tsx must be removed');
  assert.ok(!existsSync(path.join(root, 'src/ArchitectShellHeader.tsx')), 'ArchitectShellHeader.tsx must be removed');
  assert.match(app, /window\.location\.href = appPath\('\/project'\)/);
});

test('AppHeader and ProjectMode More menus share All Logs and omit legacy diagnostic dump items', () => {
  const header = read('src/AppHeader.tsx');
  const project = read('src/ProjectMode.tsx');
  assert.match(header, /data-testid="all-logs-menu-item"/);
  assert.match(project, /data-testid="all-logs-menu-item"/);
  assert.doesNotMatch(header, /Diagnostic log/);
  assert.doesNotMatch(project, /Run system diagnostics/);
  assert.doesNotMatch(project, /Download diagnostic logs/);
});

test('Commit badge is wired for all shells that show ModeMenu', () => {
  assert.match(read('src/CommitBadge.tsx'), /data-testid="commit-badge"/);
  assert.match(read('src/AppHeader.tsx'), /CommitBadge/);
  assert.match(read('src/ProjectMode.tsx'), /CommitBadge/);
});

test('ImmoGR foreground button is bound only to the checked-in locality archive', () => {
  const app = read('src/App.tsx');
  const main = read('src/main.tsx');
  const page = read('src/ImmoGR.tsx');
  const server = read('server.ts');
  const engine = read('server/immogr/index.ts');
  assert.match(app, /data-testid="start-immogr"/);
  assert.match(main, /path === '\/immogr'/);
  assert.match(page, /data-testid="immogr-source-first-search"/);
  assert.match(page, /Local search/);
  assert.match(page, /External search/);
  assert.match(page, /\/api\/immogr\/external-search/);
  assert.match(page, /fetch\('\/api\/immogr\/search-all\?offset='/);
  assert.match(page, /immogr-candidate-cards/);
  assert.match(server, /registerImmoGRRoutes\(app,/);
  assert.doesNotMatch(server, /runImmoGRProviderSearch/);
  assert.match(engine, /searchLocalityArchive\(localityId, query\)/);
  assert.match(engine, /externalSearchProvidersInvoked: false/);
  assert.match(engine, /RETIRED_EXTERNAL_DISCOVERY/);
  assert.doesNotMatch(engine, /buildProviderDiscoveryQueries|collectProviderDiscoverySources|dependencies\.search|crawlRegisteredSources/);
  assert.doesNotMatch(main, /import\('\.\/ImmoFinder\.tsx'\)/);
  assert.doesNotMatch(server, /registerImmoFinderRoutes|callImmoLlm|stopImmoFinderWorker/);
});

test('ImmoFinder executable runtime and restore workflows are physically absent', () => {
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
});

test('ImmoGR namespace is independent of legacy ImmoFinder modules and storage', () => {
  const engine = read('server/immogr/index.ts');
  const types = read('src/immogr/types.ts');
  const config = JSON.parse(read('config/immogr/sources.json'));
  assert.doesNotMatch(engine, /fetchPageText|fetchSerperDigest\(|immofinder/i);
  assert.doesNotMatch(types, /immofinder/i);
  assert.ok(config.sources.length >= 5);
  assert.ok(config.sources.every((source) => source.status !== 'active'));
});

test('ImmoGR runtime has no retired ImmoFinder migration files or executable modules', () => {
  const migrationRunner = read('scripts/migrate.mjs');
  assert.match(migrationRunner, /const files = allFiles;/);
  assert.doesNotMatch(migrationRunner, /isRetiredImmoFinderMigration|immofinder/i);
  const migrations = readdirSync(path.join(root, 'migrations'));
  assert.equal(migrations.some((name) => /^0(2[0-9]|30)_immofinder/i.test(name)), false);
  assert.equal(migrations.some((name) => /immofinder/i.test(name)), false);
  for (const legacyPath of ['server/immofinder', 'server/immofinderRoutes.ts', 'src/immoCard.ts']) {
    assert.equal(existsSync(path.join(root, legacyPath)), false, legacyPath + ' must be absent');
  }
});


test('ImmoGR instructions enforce the direct-to-owner historical rental prospect mission', () => {
  const agents = read('docs/AGENTS_IMMOGR.md');
  const mission = read('docs/IMMOGR_MISSION_AND_METHOD.md');
  const product = read('docs/IMMOGR_PRODUCT_SPECIFICATION.md');
  const acceptance = read('docs/IMMOGR_ACCEPTANCE_CRITERIA.md');
  assert.match(agents, /Potential Landlord Register/);
  assert.match(agents, /Reference lists and benchmark targets are not search inputs/);
  assert.match(mission, /direct-to-owner rental prospecting research system/);
  assert.match(mission, /historical local accommodation evidence/);
  assert.match(mission, /fully enumerated|every individual accommodation entry/i);
  assert.match(mission, /owner\/contact intelligence/i);
  assert.match(mission, /Tier 5 — portals, aggregators, agencies \(supporting only\)/);
  assert.match(mission, /a current advertisement is not required|A current listing is not required/i);
  assert.match(mission, /No automated outreach/);
  assert.match(product, /single result type, the property record/);
  assert.match(product, /No result-surface split and no monthly-rent or room-count admission contract exists/);
  assert.doesNotMatch(product, /Surface A|Surface B/);
  assert.match(product, /no monthly-rent or room-count admission contract exists/i);
  assert.match(acceptance, /No portal-first or agency-first strategy/);
});


test('ImmoGR shows locality selection, filter settings, search action and rental-register-style property cards', () => {
  const immo = read('src/ImmoGR.tsx');
  assert.match(immo, /data-testid="immogr-filter-settings"/);
  assert.match(immo, /data-testid="immogr-locality-picker"/);
  assert.match(immo, /data-testid="immogr-locality-checkbox"/);
  assert.match(immo, /Choose any number of localities/);
  assert.doesNotMatch(immo, /data-testid="immogr-locality-dropdown"/);
  assert.doesNotMatch(immo, /selectorOpen|setSelectorOpen/);
  assert.match(immo, /Local search/);
  assert.match(immo, /External search/);
  assert.match(immo, /data-testid="immogr-candidate-cards"/);
  for (const label of ['Address:', 'Number of rooms:', 'Price:', 'Description:', 'Additional details', 'Sources:']) assert.ok(immo.includes(label), label);
  assert.match(immo, /#0000ee/);
  assert.doesNotMatch(immo, /#cc0000/);
  assert.match(immo, /href=\{source\.url\}/);
  assert.doesNotMatch(immo, /immogr-archive-status|immogr-archive-coverage|immogr-archive-documents/);
  assert.doesNotMatch(immo, /data-testid="immogr-prospect-filter"/);
  assert.doesNotMatch(immo, /data-testid="immogr-property-prospect"/);
});
