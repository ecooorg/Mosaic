import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreProductLabReview } from '../scripts/product-lab-score.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lab = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/product-lab-scenarios.json'), 'utf8'));

describe('Mosaic Product Lab scenario contract', () => {
  it('defines all four workspaces with independent rubrics and bounded scenarios', () => {
    assert.deepEqual(Object.keys(lab.workspaces).sort(), ['architect', 'expert', 'immogr', 'simple']);
    for (const [name, workspace] of Object.entries(lab.workspaces)) {
      assert.ok(Array.isArray(workspace.rubric) && workspace.rubric.length >= 4, name);
    }
    assert.ok(lab.workspaces.simple.scenarios.length >= 3);
    assert.ok(lab.workspaces.expert.scenarios.length >= 2);
    assert.equal(lab.defaults.maxChatScenarios, 5);
    assert.deepEqual(lab.workspaces.expert.scenarios.find(x => x.id === 'expert-quantitative').checks.expectedNumbers, [11700, 3600, 12461.54]);
  });

  it('runs both distinct ImmoGR search modes against one bounded test locality', () => {
    assert.equal(lab.workspaces.immogr.defaultLocalityId, 'chur');
    assert.equal(lab.workspaces.immogr.defaultLocalityName, 'Chur');
    assert.match(lab.workspaces.immogr.notes, /read-only canonical-archive query/i);
    const runner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab.mjs'), 'utf8');
    assert.ok(runner.includes('/api/immogr/search-all'));
    const userBrowser = fs.readFileSync(path.join(ROOT, 'scripts/product-lab-user-browser.mjs'), 'utf8');
    assert.ok(userBrowser.includes('immogr-external-search'));
    assert.ok(!runner.includes("request('/api/immogr/external-search'"));
    assert.match(userBrowser, /autoImportedIntoCanonicalRegistry: false/);
    assert.ok(!runner.includes("request('/api/immogr/process'"));
  });

  it('includes a real user-interface browser journey for Simple chat', () => {
    const browserRunner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab-user-browser.mjs'), 'utf8');
    assert.match(browserRunner, /continue as guest/i);
    assert.match(browserRunner, /conversation-message\.assistant/);
    assert.match(browserRunner, /simpleFollowupAnswer/);
    assert.match(browserRunner, /immogr-external-search/);
    assert.match(browserRunner, /immogr-source-first-search/);
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/product-lab-live.yml'), 'utf8');
    assert.match(workflow, /product-lab-user-browser/);
  });


  it('uses short-lived GitHub OIDC for staging-only privileged Product Lab access', () => {
    const runner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab.mjs'), 'utf8');
    const auth = fs.readFileSync(path.join(ROOT, 'scripts/product-lab-auth.mjs'), 'utf8');
    const worker = fs.readFileSync(path.join(ROOT, 'cloudflare/worker/worker.js'), 'utf8');
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/product-lab-live.yml'), 'utf8');
    assert.match(runner, /productLabAuthorizationHeader/);
    assert.doesNotMatch(runner, /PRODUCT_LAB_SESSION_TOKEN/);
    assert.match(auth, /ACTIONS_ID_TOKEN_REQUEST_URL/);
    assert.match(auth, /mosaic-product-lab/);
    assert.match(auth, /workflow_dispatch/);
    // Both sides must accept the post-deploy trigger.
    assert.match(auth, /"push", "workflow_run"/);
    assert.match(worker, /"push", "workflow_run"/);
    assert.match(worker, /verifyProductLabOidc/);
    assert.match(worker, /claims\.repository !== "ecooorg\/Mosaic"/);
    assert.match(worker, /claims\.ref !== "refs\/heads\/main"/);
    assert.match(worker, /claims\.workflow_ref !== "ecooorg\/Mosaic\/.github\/workflows\/product-lab-live\.yml@refs\/heads\/main"/);
    assert.match(workflow, /id-token: write/);
    assert.doesNotMatch(workflow, /PRODUCT_LAB_SESSION_TOKEN/);
  });

  it('adds AI-based semantic evaluation to both chat workspaces', () => {
    const runner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab.mjs'), 'utf8');
    assert.match(runner, /evaluateChatBatch/);
    assert.match(runner, /separate Mosaic product-quality evaluator/);
    assert.match(runner, /criticalIssues/);
    assert.match(runner, /OVERALL_SCORE=0/);
    assert.match(runner, /One separate Expert-workspace evaluation per answer/);
  });

  it('uses a small Architect task with explicit, accessible controls', () => {
    const request = lab.workspaces.architect.scenario.request;
    for (const term of ['Add button', 'checkbox', 'All, Active, Completed filters', 'Delete button', 'localStorage']) {
      assert.ok(request.toLowerCase().includes(term.toLowerCase()), term);
    }
  });

  it('turns the workflow red on a broken workspace and parses the judge fields', () => {
    const finalize = fs.readFileSync(path.join(ROOT, 'scripts/product-lab-finalize.mjs'), 'utf8');
    assert.match(finalize, /process\.exitCode = 1/);
    const runner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab.mjs'), 'utf8');
    const issues = runner.match(/raw\.match\((\/\^ISSUES.*?\/im)\)/)[1];
    assert.equal(new Function('return ' + issues)().exec('ISSUES=wrong total')[1], 'wrong total');
    assert.doesNotMatch(runner, /hasIndexHtml && hasPackageJson/);
  });

  it('runs generated Architect code only in a no-network browser sandbox', () => {
    const browserRunner = fs.readFileSync(path.join(ROOT, 'scripts/product-lab-architect-browser.mjs'), 'utf8');
    assert.match(browserRunner, /--network=none/);
    assert.match(browserRunner, /blockedExternalRequests/);
    assert.match(browserRunner, /persistenceAfterReload/);
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/product-lab-live.yml'), 'utf8');
    assert.match(workflow, /product-lab:architect-browser/);
    assert.match(workflow, /playwright install --with-deps chromium/);
  });
});

describe('Product Lab reviewer scoring', () => {
  it('passes only when every criterion is scored and mean is at least 3/4', () => {
    const result = scoreProductLabReview({
      runId: 'review-1',
      reviews: [{ workspace: 'simple', scenarioId: 'S1', criteria: [
        { criterion: 'accuracy', score: 3 }, { criterion: 'clarity', score: 4 },
      ] }],
    });
    assert.equal(result.status, 'PASS');
    assert.equal(result.workspaces.simple.meanScore, 3.5);
  });

  it('keeps incomplete reviewer evidence incomplete', () => {
    const result = scoreProductLabReview({
      reviews: [{ workspace: 'expert', scenarioId: 'E1', criteria: [
        { criterion: 'depth', score: 4 }, { criterion: 'accuracy', score: null },
      ] }],
    });
    assert.equal(result.status, 'INCOMPLETE');
    assert.equal(result.workspaces.expert.status, 'INCOMPLETE');
  });

  it('rejects scores outside the declared 0-4 scale', () => {
    assert.throws(() => scoreProductLabReview({
      reviews: [{ workspace: 'simple', criteria: [{ criterion: 'accuracy', score: 5 }] }],
    }), /SCORE_MUST_BE_INTEGER_0_TO_4_OR_NULL/);
  });
});

describe('Blinded reference evaluation', () => {
  it('shuffles reproducibly, hides workspace and provider from the judge and counts coverage from yes/no lines', async () => {
    const { shuffleWithSeed, buildJudgePrompt, parseJudgement, summarizeReference } = await import('../scripts/product-lab-reference.mjs');
    const reference = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/product-lab-reference.json'), 'utf8'));
    assert.ok(reference.questions.length >= 8);
    assert.deepEqual(shuffleWithSeed([1, 2, 3, 4, 5, 6], 'seed'), shuffleWithSeed([1, 2, 3, 4, 5, 6], 'seed'));
    const question = reference.questions.find(item => item.id === 'ref-break-even');
    const prompt = buildJudgePrompt(question, 'Break even at 300 items.', 'B');
    assert.doesNotMatch(prompt, /gemini|provider|workspace/i);
    const verdict = parseJudgement('FACT_1=no\nFACT_2=yes\nWRONG_1=no', question);
    assert.equal(verdict.complete, true);
    assert.equal(verdict.coverage, 0.5);
    assert.equal(parseJudgement('FACT_1=yes', question).complete, false);
    assert.equal(summarizeReference([{ id: 'a', status: 'SCORED', coverage: 1, wrongClaims: [] }], 0.7).status, 'PASS');
    assert.equal(summarizeReference([{ id: 'a', status: 'SCORED', coverage: 1, wrongClaims: ['x'] }], 0.7).status, 'NEEDS_ATTENTION');
    assert.equal(summarizeReference([{ id: 'a', status: 'NOT_RUN', coverage: 0, wrongClaims: [] }], 0.7).status, 'NOT_RUN');
  });
});
