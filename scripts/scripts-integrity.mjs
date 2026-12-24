#!/usr/bin/env node
/** Enforces scripts/ allowlist: no per-patch pNNN tools, no retired one-offs. */
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const scriptsDir = join(root, 'scripts');

function ok(msg) { console.log('OK', msg); }
function fail(msg) { console.error('FAIL', msg); process.exit(1); }

const ALLOW = new Set([
  'acceptanceReport.mjs', 'api-contract-coverage.mjs', 'architectureChangeImpact.mjs',
  'architectureCheckBoundaries.mjs', 'architectureGenerateModuleMap.mjs', 'architectureLib.mjs',
  'architectureVerifyChange.mjs', 'assistant-run-summary.mjs',
  'backup-restore-check.mjs', 'baseline-eval.mjs', 'capabilityGenerateGraph.mjs', 'capabilityGraphLib.mjs',
  'carousel-live-smoke.mjs', 'carousel-ops-probe.mjs', 'carousel-render-probe.mjs', 'carousel-search-smoke.mjs',
  'carousel-verify.mjs', 'check-bundle-budget.mjs', 'check-version.mjs', 'ci-evidence-gate.mjs', 'ci-run-history.mjs', 'ci-summary.mjs',
  'collect-platform-logs.mjs', 'contextSelect.mjs', 'contextSelectLib.mjs', 'copy-server-config.mjs',
  'agents-publish.mjs', 'workflow-alerts.mjs', 'archive-workflow-logs.py', 'dagLib.mjs', 'diagnostics-report.mjs', 'diagnostics-summary.mjs', 'docs-env-example-check.mjs',
  'docs-integrity.mjs', 'docs-reference-integrity.mjs', 'openai-live-smoke.mjs', 'docsCheckInventories.mjs', 'docsGenerateInventories.mjs',
  'evidence-collect.mjs', 'evidence-to-markdown.mjs', 'evidenceLib.mjs',
  'fix-agents-contract.mjs', 'fix-ci-scripts.mjs', 'gate-eval.mjs', 'golden-eval.mjs', 'golden-tasks.json',
  'immogr-archive-budget.mjs', 'immogr-archive-collect.mjs', 'immogr-archive-process.mjs', 'immogr-batch-trigger.mjs', 'immogr-contact-audit.mjs', 'immogr-drive-export.mjs', 'immogr-contact-enrichment.py', 'immogr-extract-manual-zips.py', 'immogr-second-pass-enrichment.py', 'immogr-independent-benchmark.mjs', 'immogr-local-page-fetch.mjs', 'immogr-local-probe-batch.mjs', 'immogr-property-card-export.mjs', 'immogr-public-smoke.mjs', 'immogr-gwr-enrichment.py', 'immogr-integrate-manual-research.mjs', 'immogr-integrate-valuation-candidate.mjs', 'immogr-integrate-discovery-batch.mjs', 'immogr-manual-research-fields.mjs', 'immogr-manual-zip-import.py',
  'restore-verify-test.mjs',
  'lint-copy.mjs', 'migrate.mjs', 'monitor-connections.mjs', 'pack-simple.mjs', 'pages-browser-smoke.mjs', 'pages-screens-check.mjs', 'patch-pack.mjs',
  'patch-quality-report.mjs', 'patch-tools.mjs', 'project-user-value-eval.mjs', 'project-user-value-live.mjs', 'product-lab.mjs', 'product-lab-reference.mjs', 'immogr-candidates-export.mjs', 'data-backup.mjs', 'data-backup-lib.mjs', 'data-restore.mjs', 'data-restore-rehearsal.mjs', 'product-lab-auth.mjs', 'product-lab-score.mjs', 'product-lab-architect-browser.mjs', 'product-lab-finalize.mjs', 'product-lab-user-browser.mjs', 'product-lab-features.mjs', 'chat-regression.mjs',
  'run-dag.mjs', 'schemaValidate.mjs', 'scripts-integrity.mjs', 'start.mjs', 'statusGraph.mjs', 'verify-connections.mjs',
  'version-metadata.mjs', 'workflow-preflight.mjs', 'write-build-stamp.mjs',
]);

const names = readdirSync(scriptsDir).filter((n) => {
  try { return statSync(join(scriptsDir, n)).isFile(); } catch { return false; }
});
const unknown = names.filter((n) => !ALLOW.has(n));
if (unknown.length) fail(`scripts/ not on allowlist: ${unknown.join(', ')}`);
if (!unknown.length) ok(`scripts/ layout (${names.length} files on allowlist)`);
