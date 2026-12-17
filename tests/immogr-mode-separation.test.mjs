import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const worker = await readFile(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
const ui = await readFile(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
test('ImmoGR local and external actions have separate UI contracts', () => {
  assert.match(ui, /data-testid="immogr-source-first-search"[^]*?runLocalSearch/);
  assert.match(ui, /data-testid="immogr-external-search"[^]*?runExternalSearch/);
  const local = ui.slice(ui.indexOf('async function runLocalSearch'), ui.indexOf('async function runExternalSearch'));
  assert.match(local, /loadCanonicalArchive\(\)/);
  assert.doesNotMatch(local, /external-search|webSearch|immogr\/process/);
  const external = ui.slice(ui.indexOf('async function runExternalSearch'), ui.indexOf('const allCards='));
  assert.match(external, /\/api\/immogr\/external-search/);
  assert.match(external, /envelope\?\.data\|\|envelope/);
});
test('legacy ambiguous ImmoGR process route is blocked and external discovery is explicit', () => {
  const legacy = worker.slice(worker.indexOf('path === "immogr/process"'), worker.indexOf('path === "immogr/external-search"'));
  assert.match(legacy, /LEGACY_IMMOGR_ROUTE_DISABLED/);
  assert.doesNotMatch(legacy, /runImmoGRDiscoveryCycle/);
  const external = worker.slice(worker.indexOf('path === "immogr/external-search"'), worker.indexOf('path === "immogr/search-all"'));
  assert.match(external, /runImmoGRDiscoveryCycle/);
  assert.match(worker, /"\/api\/immogr\/external-search"/);
  assert.doesNotMatch(worker.slice(worker.indexOf('const guestRoutes'), worker.indexOf('const guestChat')), /"\/api\/immogr\/process"/);
});
test('external discovery tries Tavily first and Brave only as a fallback', () => {
  const helper = worker.slice(worker.indexOf('async function immoGRExternalSearchEvidence'), worker.indexOf('async function runImmoGRDiscoveryCycle'));
  assert.ok(helper.indexOf('provider: "tavily"') < helper.indexOf('provider: "brave"'));
  assert.match(helper, /fallbackUsed/);
  assert.match(worker, /immoGRExternalSearchEvidence\(env,query/);
});
