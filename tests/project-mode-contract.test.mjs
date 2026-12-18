/**
 * Category: project mode — entry routes, ProjectMode shell, no Lab.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('ProjectMode module is the sole Project workspace UI', () => {
  assert.ok(existsSync(path.join(root, 'src/ProjectMode.tsx')));
  const main = read('src/main.tsx');
  assert.match(main, /lazy\(\(\) => import\('\.\/ProjectMode\.tsx'\)\)/);
  assert.doesNotMatch(main, /ArchitectLab/);
});

test('project routes stay registered on the server', () => {
  const server = read('server.ts');
  assert.match(server, /registerProjectRoutes/);
});

test('builder recovery suite remains available for Project appBuilder path', () => {
  assert.ok(existsSync(path.join(root, 'tests/project-builder-recovery.test.mjs')));
});


test('P127.7 exposes project-scoped artifact inventory, immutable versions and inspection', () => {
  const routes = read('server/projectRoutes.ts');
  const repo = read('server/artifactRepository.ts');
  const ui = read('src/ProjectMode.tsx');
  assert.match(routes, /api\/projects\/:projectId\/artifact-versions/);
  assert.match(routes, /api\/projects\/:projectId\/artifacts\/:artifactId\/inspect/);
  assert.match(routes, /readArtifactBytes\(req\.params\.artifactId, requestedVersion\)/);
  assert.match(repo, /export async function listProjectArtifactVersions/);
  assert.match(repo, /m\.project_id, a\.filename/);
  assert.match(routes, /meta\.project_id !== project\.id/);
  assert.match(ui, /All immutable versions/);
  assert.match(ui, /inspectProjectArtifact/);
});

test('P127.11 package metadata advances product patch without changing major version', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.version, /^\d+$/);
  assert.match(pkg.patch, new RegExp(`^${pkg.version}\\.\\d+[a-z]?$`));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.patch, pkg.patch);
  assert.equal(lock.packages[''].patch, pkg.patch);
});

test('P127.12 ProjectMode wires continue and source ZIP upload', () => {
  const ui = read('src/ProjectMode.tsx');
  const routes = read('server/projectRoutes.ts');
  assert.match(routes, /\/api\/projects\/:projectId\/code\/continue/);
  assert.match(routes, /\/api\/projects\/:projectId\/artifacts\/upload/);
  assert.match(routes, /createdBy: 'user_upload'/);
  assert.match(ui, /code\/continue/);
  assert.match(ui, /artifacts\/upload/);
  assert.match(ui, /data-testid="project-continue-panel"/);
  assert.match(ui, /data-testid="project-continue-submit"/);
  assert.match(ui, /Improve this program/);
  assert.match(ui, /uploadSourceZip/);
});

test('P127.12 static ZIP usage instructions avoid forced Render deploy', () => {
  const src = read('src/projectAppBuilder.ts');
  assert.match(src, /Open `index\.html` in a browser/);
  assert.match(src, /Improve this program/);
  assert.doesNotMatch(src, /looksStatic[\s\S]{0,200}Render or Railway: create a Web Service/);
});

test('P127.13 Files-first Project workspace hides analysis until Advanced', () => {
  const ui = read('src/ProjectMode.tsx');
  assert.match(ui, /useState<'results' \| 'plan' \| 'delivery' \| 'journal' \| 'data'>\('journal'\)/);
  assert.match(ui, /data-testid="project-analysis-advanced"/);
  assert.match(ui, /showDevData && <div data-testid="project-analysis-advanced"/);
  assert.match(ui, /Hide advanced/);
  assert.match(ui, /Create a program or upload a source ZIP/);
  assert.doesNotMatch(ui, /!lastRun && artifacts\.length === 0 \? 'Run an analysis\.'/);
});

test('P127.14 workspace copy stays short and avoids raw JSON label', () => {
  const ui = read('src/ProjectMode.tsx');
  assert.match(ui, /Local analysis files on this device only/);
  assert.doesNotMatch(ui, /Raw JSON/);
  assert.match(ui, /Project data/);
  const routes = read('server/projectRoutes.ts');
  assert.match(routes, /Uint8Array\.from\(bytes\)/);
});

test('P127.15 Project Mode defaults to chat surface', () => {
  const ui = read('src/ProjectMode.tsx');
  const chat = read('src/ProjectChat.tsx');
  assert.match(ui, /from '\.\/ProjectChat\.tsx'/);
  assert.match(ui, /useState<'chat' \| 'advanced'>\('chat'\)/);
  assert.match(ui, /viewMode === 'chat'/);
  assert.match(ui, /data-testid="project-back-to-chat"/);
  assert.match(chat, /data-testid="project-chat"/);
  assert.match(chat, /data-testid="project-chat-input"/);
  assert.match(chat, /data-testid="project-chat-send"/);
  assert.match(chat, /code\/build/);
  assert.match(chat, /code\/continue/);
  assert.match(chat, /Download source ZIP/);
});

test('P127.16 plan prompt version and truncation recovery are wired in appBuilder', () => {
  const prompts = read('appBuilder/core-prompts.ts');
  const engine = read('appBuilder/core-engine.ts');
  const stack = read('appBuilder/stack-static-site.ts');
  // P127.34 bumped plan prompt to v6 (compact-first planning).
  assert.match(prompts, /app_builder\.plan\.v6/);
  assert.match(prompts, /Never put the whole game/);
  assert.match(stack, /ensureMultiFileStaticPlan/);
  assert.match(engine, /ensureMultiFileStaticPlan/);
  assert.match(engine, /unit_repair_compact/);
  assert.match(engine, /truncated_unit:/);
});

test('P127.17 intent stage and goal adequacy wired in engine', () => {
  const engine = read('appBuilder/core-engine.ts');
  const intent = read('appBuilder/intent-brief.ts');
  assert.match(engine, /stage = 'intent'/);
  assert.match(engine, /buildIntentPrompt/);
  assert.match(engine, /assessGoalAdequacy/);
  assert.match(engine, /goal_adequacy_failed/);
  assert.match(intent, /app_builder\.intent\.v2/);
  assert.match(intent, /expandedGoal/);
});

test('P127.17b plan paths stay flat (no nested folders)', () => {
  const intent = read('appBuilder/intent-brief.ts');
  const plan = read('appBuilder/core-plan.ts');
  assert.doesNotMatch(intent, /js\/main\.js/);
  assert.match(plan, /isFlatPackagePath|segments\.length > 2/);
});

test('P127.25: project chat shows per-file build progress with download controls', async () => {
  const { readFileSync } = await import('node:fs');
  const chat = readFileSync(new URL('../src/ProjectChat.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../src/BuildFilesPanel.tsx', import.meta.url), 'utf8');
  assert.match(chat, /<BuildFilesPanel/);
  for (const id of ['build-files', 'build-file', 'build-file-download', 'build-files-archive']) assert.match(panel, new RegExp(`data-testid="${id}"`));
  assert.match(panel, /ready:\s*'#2fbf71'/); assert.match(panel, /working:\s*'#e5484d'/);
});

test('P127.27 build replies show no partial-validation banner and no deploy instructions', () => {
  for (const rel of ['src/ProjectChat.tsx', 'src/ProjectMode.tsx', 'src/ProjectNoviceWizard.tsx']) {
    const src = read(rel);
    assert.doesNotMatch(src, /validation was only partial/, rel);
    assert.doesNotMatch(src, /manualDeployInstructions/, rel);
  }
});


test('startup loads dotenv before validating and applying database migrations', () => {
  const pkg = JSON.parse(read('package.json'));
  const start = read('scripts/start.mjs');
  assert.equal(pkg.scripts.start, 'node scripts/start.mjs');
  assert.ok(pkg.scripts['db:migrate'].includes('--import dotenv/config'));
  assert.ok(start.startsWith("import 'dotenv/config';"));
  assert.ok(start.indexOf("await import('./migrate.mjs')") < start.indexOf("await import('../dist-server/server.js')"));
  assert.ok(start.includes('process.env.DATABASE_URL'));
  assert.ok(start.includes('process.env.ENABLE_PROJECT_MODE'));
});


test('names a project after its subject, not the request wording', async () => {
    const { suggestProjectName } = await import('../src/projectAppBuilder.ts');
    assert.equal(suggestProjectName('создай игру тетрис'), 'тетрис');
    assert.equal(suggestProjectName('Make me a simple todo app'), 'todo');
    assert.equal(suggestProjectName('create app'), 'app');
    assert.equal(suggestProjectName(''), 'my-app');
});
test('injects the probe into the page head and judges results honestly', async () => {
    const { injectProbe, judgeProbe } = await import('../src/builtProgramCheck.ts');
    assert.match(injectProbe('<html><head><title>x</title></head><body></body></html>', 'n1'), /<head><script>[\s\S]*"n1"/);
    assert.match(injectProbe('<p>no head</p>', 'n2'), /^<script>/);
    assert.equal(judgeProbe(null).status, 'NOT_RUN');
    assert.equal(judgeProbe({ errors: ['boom'], clickedControl: null, canvasCount: 1, visibleControls: 1, screenChanged: true }).status, 'FAIL');
    assert.equal(judgeProbe({ errors: [], clickedControl: 'Start', canvasCount: 1, visibleControls: 1, screenChanged: false }).status, 'WARN');
    assert.equal(judgeProbe({ errors: [], clickedControl: 'Start', canvasCount: 1, visibleControls: 1, screenChanged: true }).status, 'PASS');
});

test('History is kept per agent: dialogues carry a tag, older ones are classified, Project opens its own list', async () => {
  const { emptyDecision, decisionWorkspace } = await import('../src/decision.ts');
  const fresh = emptyDecision();
  assert.equal(decisionWorkspace(fresh), 'simple');
  assert.equal(decisionWorkspace({ ...fresh, workspace: 'expert' }), 'expert');
  assert.equal(decisionWorkspace({ ...fresh, workspace: 'simple', step: 'ATTACK' }), 'simple');
  assert.equal(decisionWorkspace({ ...fresh, step: 'EXPAND' }), 'expert');
  assert.equal(decisionWorkspace({ ...fresh, evidence: [{ id: 'e1' }] }), 'expert');
  const app = read('src/App.tsx');
  assert.match(app, /decisionWorkspace\(d\) === \(expertMode \? 'expert' : 'simple'\)/);
  const project = read('src/ProjectMode.tsx');
  const button = project.slice(project.indexOf('architect-conversation-history'), project.indexOf('architect-conversation-history') + 400);
  assert.doesNotMatch(button, /biforge-open-history|biforge-start-mode/);
});
