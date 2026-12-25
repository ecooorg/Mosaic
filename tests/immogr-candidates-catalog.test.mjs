import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
const leads = readFileSync(new URL('../cloudflare/worker/immogr-leads.js', import.meta.url), 'utf8');

test('ImmoGR exposes a separate Candidates view and loads the dedicated all-leads endpoint', () => {
  assert.ok(ui.includes('data-testid="immogr-candidates-catalog"'));
  assert.ok(ui.includes('>Candidates{candidateCatalogLoading?'));
  assert.ok(ui.indexOf('<button type="button" data-testid="immogr-save-html"') < ui.indexOf('<button type="button" data-testid="immogr-candidates-catalog"'), 'Candidates is the fourth button in the default top row.');
  assert.ok(ui.includes("flexWrap:'nowrap'"), 'The four controls stay on one row at every viewport width.');
  assert.ok(ui.includes("width:'100%',minWidth:0,boxSizing:'border-box'"), 'The controls fit inside the viewport without horizontal overflow.');
  assert.ok(ui.includes("flex:'1 1 0',minWidth:0"), 'Controls shrink evenly without forcing a wrap.');
  assert.match(ui, /fetch\('\/api\/immogr\/candidates\?view=rows&offset='/);
  assert.match(ui, /data-testid="immogr-candidate-catalog"/);
  assert.match(ui, /data-testid="immogr-candidate-cards"/);
  assert.match(ui, /card\.discoveryRecord&&/);
});

test('candidate HTML export contains only the candidate catalogue and uses its own filename', () => {
  assert.match(ui, /catalogView==='candidates'\?'ImmoGR — Candidates'/);
  assert.match(ui, /immogr-candidates-/);
  assert.match(ui, /clone\.replaceChildren\(\.\.\.\[embeddedStyle,candidateOnly\]/);
});

test('candidate API queries the complete discovery ledger without filtering or limiting records', () => {
  assert.match(worker, /path === "immogr\/candidates" && method === "GET"/);
  const start = worker.indexOf('async function listAllImmoGRCandidateCards');
  const end = worker.indexOf('\nasync function ', start + 10);
  assert.ok(start >= 0 && end > start);
  const query = worker.slice(start, end);
  const sql = query.match(/prepare\("(SELECT [^"]+)"\)/)?.[1] || '';
  assert.match(sql, /^SELECT \* FROM immogr_discovery_leads/);
  assert.doesNotMatch(sql, /\bWHERE\b|\bLIMIT\b/);
  assert.match(query, /\.map\(leadRowToCard\)/);
  assert.match(leads, /discoveryRecord:\{\.\.\.row,extracted,evidence\}/);
});


test('guest mode sends the guest marker for both ImmoGR catalogues and Worker allows read-only guest routes', () => {
  assert.match(ui, /function immogrReadHeaders/);
  assert.match(ui, /sessionStorage\.getItem\('mosaic-guest-mode'\)==='1'/);
  assert.match(ui, /fetch\('\/api\/immogr\/search-all\?offset=/);
  assert.match(ui, /fetch\('\/api\/immogr\/candidates\?view=rows&offset='/);
  assert.match(worker, /request\.method === "POST" && url\.pathname === "\/api\/immogr\/search-all"/);
  assert.match(worker, /request\.method === "GET" && \(url\.pathname === "\/api\/immogr\/candidates" \|\|/);
  assert.match(worker, /guestImmoGRRead/);
});
