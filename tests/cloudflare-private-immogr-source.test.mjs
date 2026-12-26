import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import worker from '../cloudflare/worker/worker.js';
import { createCloudflareApiAdapter } from '../src/platform/cloudflareApiAdapter.ts';
import { applyCaptures, capturesFor, fieldsFromPage, isListPage } from '../cloudflare/worker/immogr-fields.js';

const token = 'mosaic-session-token';
const path = '/api/immogr/search-all?offset=99999999';

function sessionDb() {
  return {
    prepare(sql) {
      return {
        bind() {
          return {
            first: async () => ({ id: 'gh:42', github_user_id: '42', github_login: 'owner', session_id: 'session-1' }),
            run: async () => ({ success: true }),
          };
        },
      };
    },
  };
}

function authRequest({ guest = false, authenticated = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (authenticated) headers.Authorization = 'Bearer ' + token;
  if (guest) headers['X-Mosaic-Guest'] = '1';
  return new Request('https://mosaic-api-staging.ecooorg.workers.dev' + path, {
    method: 'POST',
    headers,
    body: '{}',
  });
}

function manifestResponse(latest) {
  return new Response(JSON.stringify({
    type: 'file',
    encoding: 'base64',
    content: Buffer.from(JSON.stringify(latest)).toString('base64'),
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}


test('Cloudflare browser adapter forwards the public Candidates GET without a token or guest marker', async () => {
  const calls = [];
  const adapter = createCloudflareApiAdapter(async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, headers: new Headers(init.headers) });
    return new Response(JSON.stringify({ success: true, count: 75, candidates: Array.from({ length: 75 }, (_, i) => ({ id: String(i) })) }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  });
  const response = await adapter.fetch('/api/immogr/candidates', { method: 'GET', headers: { Accept: 'application/json' } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.count, 75);
  assert.equal(body.candidates.length, 75);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.has('Authorization'), false);
});

test('guest mode can read the complete ImmoGR candidate catalogue without a rate limit or guest marker', async () => {
  const rows = [{ id: 'guest-lead', canonical_url: 'https://example.test/listing/1', title: 'Guest-visible candidate', description: 'Public listing summary', locality_id: 'chur', source_host: 'example.test', source_provider: 'public-web', published_at: null, discovered_at: '2026-12-18T00:00:00.000Z', last_seen_at: '2026-12-18T00:00:00.000Z', source_status: 'page_accessible', verification_status: 'unverified', extracted_json: JSON.stringify({ rooms: 3.5 }), evidence_json: JSON.stringify({ url: 'https://example.test/listing/1' }) }];
  let limiterCalls = 0;
  const DB = { prepare(sql) { assert.ok(sql.startsWith('SELECT * FROM immogr_discovery_leads')); return { all: async () => ({ results: rows }) }; } };
  const response = await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates', { method: 'GET', headers: { 'CF-Connecting-IP': '203.0.113.9', Accept: 'application/json' } }), {
    DB, RESULTS: { get: async () => null, put: async () => {} }, GUEST_CHAT_LIMITER: { limit: async () => { limiterCalls += 1; return { success: true }; } },
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.count, 1);
  assert.equal(body.candidates[0].title, 'Guest-visible candidate');
  assert.equal(body.candidates[0].discoveryRecord.extracted.rooms, 3.5);
  assert.equal(limiterCalls, 0, 'Read-only ImmoGR catalog access does not consume or require a rate-limit bucket.');
});

test('private ImmoGR source fails closed when the Worker secret is missing', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error('unexpected network request'); };
  try {
    const response = await worker.fetch(authRequest(), {
      DB: sessionDb(),
      RESULTS: { get: async () => null, put: async () => {} },
    });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.code, 'IMMOGR_SOURCE_UNAVAILABLE');
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('guest mode can load the canonical ImmoGR registry from the verified private Mosaic-data asset', async () => {
  const bytes = Buffer.from(JSON.stringify({ propertyId: 'opaque', filler: 'x'.repeat(1200) }) + '\n');
  const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
  const latest = {
    schemaVersion: 1,
    kind: 'mosaic.private.public-data-preservation',
    status: 'preserved_pending_runtime_cutover',
    source: { repository: 'ecooorg/Mosaic', commit: '90902f9a210d173aaf1a6fc1ff9db089b14f88c2' },
    release: { private: true, draft: true },
    registry: { path: 'data/immogr/registry/properties.jsonl', assetId: 12345, sizeBytes: bytes.length, sha256: digest },
  };
  const originalFetch = globalThis.fetch;
  const calls = [];
  const objects = new Map();
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).includes('/contents/migration/public-mosaic/latest.json')) {
      assert.equal(init.headers.Authorization, 'Bearer private-read-token');
      return manifestResponse(latest);
    }
    if (String(url).includes('/releases/assets/12345')) {
      assert.equal(init.headers.Accept, 'application/octet-stream');
      return new Response(bytes, { status: 200 });
    }
    throw new Error('Unexpected external source: ' + String(url));
  };
  const RESULTS = {
    get: async (key) => {
      const value = objects.get(key);
      return value ? { size: value.bytes.length, customMetadata: value.metadata } : null;
    },
    put: async (key, value, options = {}) => objects.set(key, {
      bytes: new Uint8Array(value),
      metadata: options.customMetadata || {},
    }),
  };
  try {
    const response = await worker.fetch(authRequest({ guest: true, authenticated: false }), {
      DB: sessionDb(),
      RESULTS,
      GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) },
      MOSAIC_DATA_GITHUB_TOKEN: 'private-read-token',
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.page.totalBytes, bytes.length);
    assert.deepEqual(calls, [
      'https://api.github.com/repos/ecooorg/Mosaic-data/contents/migration/public-mosaic/latest.json?ref=main',
      'https://api.github.com/repos/ecooorg/Mosaic-data/releases/assets/12345',
    ]);
    const stored = objects.get('immogr/properties.jsonl');
    assert.equal(stored.metadata.sourceRepository, 'ecooorg/Mosaic-data');
    assert.equal(stored.metadata.sourceSha256, digest);
    assert.equal(body.registrySyncedAt, stored.metadata.syncedAt, 'the screen is told how old the served copy is');
    const deploy = readFileSync(new URL('../.github/workflows/deploy-worker-staging.yml', import.meta.url), 'utf8');
    assert.match(deploy, /MOSAIC_DATA_GITHUB_TOKEN: \$\{\{ secrets\.ECOOORG_DATA_TOKEN \}\}/);
    assert.match(deploy, /for name in [^\n]*\bMOSAIC_DATA_GITHUB_TOKEN; do/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ImmoGR registry follows the live private Mosaic-data Git tree after hydration', async () => {
  const bytes = Buffer.from(JSON.stringify({ propertyId: 'private-live', filler: 'x'.repeat(1200) }) + '\n');
  const blobHeader = Buffer.from('blob ' + bytes.length + String.fromCharCode(0));
  const blobSha = createHash('sha1').update(Buffer.concat([blobHeader, bytes])).digest('hex');
  const commitSha = 'a'.repeat(40);
  const treeSha = 'b'.repeat(40);
  const latest = {
    schemaVersion: 1, kind: 'mosaic.private.public-data-preservation',
    status: 'private_working_tree_ready_pending_writer_cutover',
    source: { repository: 'ecooorg/Mosaic', commit: '90902f9a210d173aaf1a6fc1ff9db089b14f88c2' },
    release: { private: true, draft: true },
    registry: { path: 'data/immogr/registry/properties.jsonl', assetId: 12345, sizeBytes: bytes.length, sha256: 'sha256:' + createHash('sha256').update(bytes).digest('hex') },
    runtime: { status: 'private_working_tree_ready', repository: 'ecooorg/Mosaic-data', branch: 'main', registryPath: 'data/immogr/registry/properties.jsonl' },
  };
  const originalFetch = globalThis.fetch;
  const calls = [];
  const objects = new Map();
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url); calls.push(target);
    if (target.includes('/contents/migration/public-mosaic/latest.json')) return manifestResponse(latest);
    if (target.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { type: 'commit', sha: commitSha } }), { status: 200 });
    if (target.endsWith('/git/commits/' + commitSha)) return new Response(JSON.stringify({ tree: { sha: treeSha } }), { status: 200 });
    if (target.endsWith('/git/trees/' + treeSha + '?recursive=1')) return new Response(JSON.stringify({ truncated: false, tree: [{ path: 'data/immogr/registry/properties.jsonl', type: 'blob', sha: blobSha, size: bytes.length }] }), { status: 200 });
    if (target.endsWith('/git/blobs/' + blobSha)) { assert.equal(init.headers.Accept, 'application/vnd.github.raw'); return new Response(bytes, { status: 200 }); }
    throw new Error('Unexpected external source: ' + target);
  };
  const RESULTS = {
    get: async key => { const value = objects.get(key); return value ? { size: value.bytes.length, customMetadata: value.metadata } : null; },
    put: async (key, value, options = {}) => objects.set(key, { bytes: new Uint8Array(value), metadata: options.customMetadata || {} }),
  };
  try {
    const response = await worker.fetch(authRequest(), { DB: sessionDb(), RESULTS, MOSAIC_DATA_GITHUB_TOKEN: 'private-read-token' });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.page.totalBytes, bytes.length);
    assert.ok(calls.some(url => url.includes('/git/blobs/' + blobSha)));
    assert.ok(!calls.some(url => url.includes('/releases/assets/')));
    const stored = objects.get('immogr/properties.jsonl');
    assert.equal(stored.metadata.sourceRepository, 'ecooorg/Mosaic-data');
    assert.equal(stored.metadata.sourceCommit, commitSha);
    assert.equal(stored.metadata.sourceAssetId, 'gitblob:' + blobSha);
    assert.equal(stored.metadata.sourceSha256, 'sha256:' + createHash('sha256').update(bytes).digest('hex'));
  } finally { globalThis.fetch = originalFetch; }
});

test('live private Mosaic-data registry source passes the deployed Worker reader contract', { skip: !process.env.MOSAIC_DATA_GITHUB_TOKEN }, async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const objects = new Map();
  globalThis.fetch = async (url, init = {}) => { calls.push(String(url)); return originalFetch(url, init); };
  const RESULTS = {
    get: async key => { const value = objects.get(key); return value ? { size: value.bytes.length, customMetadata: value.metadata } : null; },
    put: async (key, value, options = {}) => objects.set(key, { bytes: new Uint8Array(value), metadata: options.customMetadata || {} }),
  };
  try {
    const response = await worker.fetch(authRequest(), { DB: sessionDb(), RESULTS, MOSAIC_DATA_GITHUB_TOKEN: process.env.MOSAIC_DATA_GITHUB_TOKEN });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.mode, 'canonical-registry');
    assert.ok(body.page.totalBytes > 1000000);
    assert.ok(calls.some(url => url.includes('/git/ref/heads/main')));
    assert.ok(calls.some(url => url.includes('/git/trees/')));
    assert.ok(calls.some(url => url.includes('/git/blobs/')));
    assert.ok(!calls.some(url => url.includes('/releases/assets/')));
    const stored = objects.get('immogr/properties.jsonl');
    assert.equal(stored.metadata.sourceRepository, 'ecooorg/Mosaic-data');
    assert.match(stored.metadata.sourceCommit, /^[a-f0-9]{40}$/);
    assert.match(stored.metadata.sourceAssetId, /^gitblob:[a-f0-9]{40}$/);
    assert.match(stored.metadata.sourceSha256, /^sha256:[a-f0-9]{64}$/);
  } finally { globalThis.fetch = originalFetch; }
});

test('ImmoGR candidate catalogue returns every D1 lead regardless of status or URL classification', async () => {
  const rows = [
    {
      id: 'inactive-lead', canonical_url: 'https://example.test/search/results', title: 'Inactive legacy candidate',
      description: 'Legacy result page retained in discovery ledger', locality_id: 'chur', source_host: 'example.test',
      source_provider: 'tavily', published_at: null, discovered_at: '2026-12-17T00:00:00.000Z',
      last_seen_at: '2026-12-18T00:00:00.000Z', source_status: 'listing_inactive', verification_status: 'verified',
      extracted_json: JSON.stringify({ rawFoundField: 'retained', rooms: 3.5 }),
      evidence_json: JSON.stringify({ provider: 'tavily', note: 'all persisted evidence retained' }),
    },
    {
      id: 'blocked-lead', canonical_url: 'https://flatfox.ch/en/flat/blocked', title: 'Blocked candidate',
      description: 'Page could not be opened', locality_id: 'laax', source_host: 'flatfox.ch',
      source_provider: 'flatfox', published_at: null, discovered_at: '2026-12-16T00:00:00.000Z',
      last_seen_at: '2026-12-18T00:00:00.000Z', source_status: 'http_403', verification_status: 'unverified',
      extracted_json: JSON.stringify({ rawFoundField: 'also retained' }),
      evidence_json: JSON.stringify({ provider: 'flatfox', response: 403 }),
    },
  ];
  const DB = {
    prepare(sql) {
      return {
        bind() {
          return {
            first: async () => ({ id: 'gh:42', github_user_id: '42', github_login: 'owner', session_id: 'session-1' }),
            run: async () => ({ success: true }),
          };
        },
        all: async () => ({ results: rows }),
      };
    },
  };
  const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates', {
    method: 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
  });
  const response = await worker.fetch(request, { DB });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.count, 2);
  assert.deepEqual(body.candidates.map(item => item.id), ['inactive-lead', 'blocked-lead']);
  assert.equal(body.candidates[0].sourceStatus, 'listing_inactive');
  assert.equal(body.candidates[0].verificationStatus, 'verified');
  assert.equal(body.candidates[0].rawFoundField, 'retained');
  assert.equal(body.candidates[0].discoveryRecord.extracted.rawFoundField, 'retained');
  assert.equal(body.candidates[0].discoveryRecord.evidence.note, 'all persisted evidence retained');
  assert.equal(body.candidates[1].sourceStatus, 'http_403');
});

test('stored listing text keeps phone numbers, e-mail addresses and prices (Owner decision 2026-12-25)', () => {
  const source = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  const line = source.match(/function cleanImmoText\(value,max=420\) \{\n(.*)\n\}/)?.[1];
  const clean = new Function('value', 'max', line);
  assert.equal(clean('CHF 1’800 / 93 m², 081 252 33 44, a@b.ch', 420), 'CHF 1’800 / 93 m², 081 252 33 44, a@b.ch');
});

test('a listing is read, typed and grouped without opening its page', async () => {
  const { fieldsFromText, listingType, groupCandidateCards, listingKey } = await import('../cloudflare/worker/immogr-fields.js');
  assert.deepEqual(fieldsFromText('Modern 4.5-room apartment, Sennereiweg 4, CHF 1800', '- **Surface living:** 93 m2'),
    { rooms: 4.5, askingRentCHF: 1800, askingRentPeriod: 'month', areaSqm: 93, address: 'Sennereiweg 4' });
  assert.equal(fieldsFromText('House', 'Purchase price CHF 1’380’000').askingRentCHF, undefined);
  assert.equal(fieldsFromText('Apartment for rent', 'CHF 1,890.– Premium 4.5 rooms').askingRentCHF, 1890);
  assert.equal(fieldsFromText('Flat', 'Pricing Price: 2200 CHF. Availability: In stock.').askingRentCHF, 2200);
  assert.equal(fieldsFromText('House', 'CHF 850,000.– Premium house').askingRentCHF, undefined);
  assert.equal(fieldsFromText('Flat', 'Miete CHF/Monat\n2\u2019050.\u2013').askingRentCHF, 2050);
  const { fieldsFromPage: read } = await import('../cloudflare/worker/immogr-fields.js');
  const gone = 'https://www.homegate.ch/rent/apartment/city-bonaduz/matching-list?expired=4003379849';
  assert.equal(read({ url: gone, text: '4.5 rooms\nDorfstrasse 15, 7402 Bonaduz' }).removed, true);
  const { applyCaptures: apply } = await import('../cloudflare/worker/immogr-fields.js');
  const stored = apply({ contacts: [], derivedFields: [] }, [{ captured_at: '2026-12-25', url: gone, fields_json: JSON.stringify({ fields: { areaSqm: 100 }, removed: false }) }]);
  assert.equal(stored.areaSqm, undefined);
  assert.equal(stored.listingType, 'inactive');
  const filled = apply({ contacts: [], derivedFields: [], description: 'Additional rental catalogue candidate' }, [{ captured_at: '2026-12-25', url: 'https://www.immoscout24.ch/mieten/4003542184', fields_json: JSON.stringify({ fields: { description: 'Parterre, ruhig' }, removed: false }) }]);
  assert.equal(filled.description, 'Parterre, ruhig', 'a placeholder note does not keep the saved description off the card');
  const lookmove = read({ title: '95 m² | Wohnung zur Miete', text: '7402 Bonaduz - Sculmserstrasse 14\nCHF 2’290.- / Monat\nWohnfläche\n95 m²\nRäume\n4.5' }).fields;
  assert.equal(lookmove.rooms, 4.5);
  assert.equal(lookmove.address, 'Sculmserstrasse 14, 7402 Bonaduz');
  assert.deepEqual(read({ title: 'newhome.ch', text: 'Inserat nicht mehr verfügbar\n3.5 Zimmer Wohnung\nHirschengasse 20, 7206 Igis\nMiete CHF/Monat\n2’050.–' }), { fields: { contacts: [] }, removed: true });
  assert.equal(listingType({ title: 'Dorfstrasse 50 - CHF 1’300’000', url: 'https://flatfox.ch/en/flat/x/1234567/' }), 'sale');
  assert.equal(listingType({ title: 'Lager in Domat/Ems mieten' }), 'not_housing');
  assert.equal(listingType({ title: 'House with large garage', description: '**No. of rooms:** 5.5', url: 'https://homegate.ch/rent/4003683283' }), 'rent');
  assert.equal(listingType({ title: 'Helle Wohnung' }), 'unclear');
  assert.equal(listingKey('https://www.homegate.ch/mieten/4003695726'), listingKey('https://homegate.ch/rent/4003695726'));
  const card = (id, url, extra = {}) => ({ id, url, title: id, localityId: 'chur', listingType: 'rent', contacts: [], ...extra });
  const grouped = groupCandidateCards([
    card('a', 'https://www.homegate.ch/mieten/4003695726', { rooms: 3.5 }),
    card('b', 'https://homegate.ch/rent/4003695726', { address: 'Testweg 1', askingRentCHF: 1500 }),
    card('c', 'https://flatfox.ch/en/flat/x/7654321/', { address: 'Testweg 1', askingRentCHF: 1500 }),
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].records.length, 2, 'the same listing number is one card that keeps both links');
  assert.equal(grouped[0].rooms, 3.5);
  assert.equal(grouped[0].possibleDuplicates.length, 1, 'a matching address and rent is only marked');
});

test('a saved page fills empty fields, keeps stored ones and adds contacts from every saved page', async () => {
  const { applyCaptures, fieldsFromPage } = await import('../cloudflare/worker/immogr-fields.js');
  const page = (text, at) => ({ captured_at: at, url: 'https://homegate.ch/rent/4003695726', fields_json: JSON.stringify(fieldsFromPage({ title: 'Flat', text })) });
  const card = applyCaptures({ rooms: 2, derivedFields: [], contacts: [] }, [
    page('Rent CHF 2,150.- per month. No. of rooms: 3.5 Tel. 081 252 33 44', '2026-01-01'),
    page('Living space 82 m2, info@verwaltung.ch', '2026-01-02'),
  ]);
  assert.equal(card.rooms, 2);
  assert.equal(card.askingRentCHF, 2150);
  assert.equal(card.areaSqm, 82);
  assert.deepEqual(card.contacts.map((item) => item.value), ['081 252 33 44', 'info@verwaltung.ch']);
});

test('MANUAL PAGE CAPTURE is an Owner requirement: red banner, helper, open route and documentation stay', async () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const screen = read('src/ImmoGR.tsx'), capture = read('src/immogr/ManualCapture.tsx'), helper = read('public/immogr-helper.user.js');
  assert.match(screen, /needsCapture&&<CaptureBanner/);
  assert.match(capture, /data-testid="immogr-capture-banner" data-immogr-card=/);
  assert.match(capture, /background: '#c5221f'/);
  assert.match(helper, /a\[data-immogr-card\]/);
  assert.match(helper, /api\/immogr\/capture/);
  assert.match(helper, /@grant\s+window\.close/);
  assert.match(helper, /GM_openInTab\(banner\.href, \{ active: false/, 'the listing loads behind ImmoGR; the Owner stays on the list');
  assert.match(capture, /state === 'saved'/, 'the banner goes without reloading the page');
  assert.match(capture, /api\/immogr\/capture\?cards=/, 'the view asks the server; a message between tabs may not arrive');
  assert.match(screen, /needsCapture=Boolean\(captureUrl\)&&!stored\.manualCapture&&/, 'a saved card shows no red banner');
  assert.match(capture, /!isResultsPage\(value\)/, 'a list of results is never offered for saving');
  assert.match(helper, /window\.close\(\);/, 'after saving, the Owner is back in ImmoGR without a message to dismiss');
  assert.match(helper, /if \(!pending \|\|[^\n]*\) return;/, 'the helper acts only on the page a banner opened');
  assert.match(screen, /captureAddress\(\[model\.propertyUrl,stored\.url/);
  for (const path of ['docs/AGENTS_IMMOGR.md', 'docs/IMMOGR_ARCHITECTURE.md', 'docs/IMMOGR_DECISIONS.md']) assert.match(read(path), /manual page capture/i, path);

  const calls = [];
  const adapter = createCloudflareApiAdapter(async (url, init = {}) => { calls.push(new Headers(init.headers).get('x-mosaic-guest')); return new Response('{"success":true}'); });
  await adapter.fetch('/api/immogr/search-all', { method: 'POST', body: '{}' });
  await adapter.fetch('/api/immogr/capture', { method: 'POST', body: '{}' });
  assert.deepEqual(calls, ['1', '1'], 'reading and saving need no sign-in and no guest choice');

  const stored = [];
  const DB = { prepare: (sql) => ({ bind(...values) { if (sql.startsWith('INSERT INTO immogr_captures')) stored.push(values); return this; }, all: async () => ({ results: [{ id: 'lead-1', canonical_url: 'https://www.homegate.ch/mieten/4003695726', title: 'x' }] }), run: async () => ({}) }) };
  const response = await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
    body: JSON.stringify({ url: 'https://homegate.ch/rent/4003695726', title: 'Flat, CHF 1800', text: 'Rent CHF 1,800 per month. 3.5 rooms. '.repeat(4) })
  }), { DB, GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) } }, { waitUntil() {} });
  const body = await response.json();
  assert.equal(body.success, true, JSON.stringify(body));
  assert.equal(stored[0][1], 'lead-1');
  const asked = await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture?cards=lead-1,other'),
    { DB: { prepare: () => ({ bind() { return this; }, all: async () => ({ results: [{ card_id: 'lead-1' }] }), run: async () => ({}) }) } }, { waitUntil() {} });
  assert.deepEqual((await asked.json()).captured, ['lead-1'], 'the open view learns which page was saved');
});

test('A list of objects is split into its entries; a card takes only the entry that names it', async () => {
  const list = 'https://chalet.myswitzerland.com/ferienwohnung/churwalden';
  const object = list + '/casa-hermi-65213f9758a44cd6afa9fde08f942b6f/';
  const items = [
    { url: object, name: 'Casa Hermi', text: 'Casa Hermi\nChurwalden\n1 Woche\nab CHF 1381.–' },
    { url: list + '/', name: 'Seite 1', text: '1' },
    { url: 'https://www.facebook.com/x/123456789', name: 'Facebook', text: '' }
  ];
  assert.equal(isListPage('https://realadvisor.ch/de/mieten/7402-bonaduz/wohnung'), true);
  assert.equal(isListPage(object), false);
  const written = [];
  const DB = { prepare: (sql) => ({ bind(...values) { if (sql.startsWith('INSERT')) written.push([sql, values]); return this; }, all: async () => ({ results: [] }), run: async () => ({}) }) };
  const post = (body) => worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' }, body: JSON.stringify(body)
  }), { DB, GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) } }, { waitUntil() {} });
  const saved = await (await post({ cardId: 'card-1', url: list + '/', pressed: list, title: 'Ferienwohnungen', text: 'Liste '.repeat(30), items })).json();
  assert.equal(saved.success, true, JSON.stringify(saved));
  assert.equal(saved.data.listed, 1);
  assert.equal(saved.data.added, 1, 'a new object becomes a candidate');
  const capture = written.find(([sql]) => sql.includes('immogr_captures'))[1];
  const row = { card_id: capture[1], url: capture[2], listing_key: capture[3], fields_json: capture[6], captured_at: capture[7] };
  const card = { id: 'other-card', displayName: 'Casa Hermi', priceText: 'Not recorded', url: list };
  const filled = applyCaptures(card, capturesFor(card, [row]));
  assert.equal(filled.listedUrl, object);
  assert.match(filled.priceText, /per week/);
  assert.equal(filled.manualCapture, undefined, 'its own page can still be loaded');
  const stranger = applyCaptures({ ...card, displayName: 'Ruggli' }, [row]);
  assert.equal(stranger.listedUrl, undefined);
  assert.ok(stranger.listParsedAt, 'the list is not asked for again');
  const empty = await post({ cardId: 'card-1', url: list, pressed: list, text: 'Liste '.repeat(30), items: [] });
  assert.equal(empty.status, 422);
});

test('a saved page is read for this object only, and a register or contact page fills nothing', () => {
  const page = fieldsFromPage({ url: 'https://flatfox.ch/en/flat/x/86439819/', title: 'Rent a 2 rooms apartment in Zizers',
    text: 'Rent a 2 rooms apartment in Zizers\nKantonsstrasse 31, CH, 7205 Zizers - CHF 980 per month\n' + 'A furnished flat near the station. '.repeat(12)
      + '\nSimilar objects around Zizers\nBildgasse 2\n7205 Zizers\nother@example-agency.ch',
    links: ['mailto:info@lenzerheide.swiss', 'mailto:null', 'tel:0041812542424', 'mailto:host@bluewin.ch'] });
  assert.equal(page.fields.address, 'Kantonsstrasse 31, 7205 Zizers');
  assert.deepEqual(page.fields.contacts.map(item => item.value), ['host@bluewin.ch']);
  assert.equal(fieldsFromPage({ title: 'Chalet', text: 'Haus - Grundst\u00fcck 500m\u00b2 - Anzahl Schlafzimmer: 3 - Ferien in den Bergen '.repeat(3) }).fields.rooms, undefined);
  const card = { contacts: [], derivedFields: [] };
  const register = { captured_at: '2026-12-25', url: 'https://www.gwr.admin.ch/de/data/supply/public_content.html', fields_json: JSON.stringify({ fields: { contacts: [] }, removed: false }) };
  assert.equal(applyCaptures(card, [register]).manualCapture, undefined);
});

test('the Owner can show only the cards that show a red banner, and no banner leads to a page without an object', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.match(read('src/ImmoGR.tsx'), /data-testid="immogr-filter-needs-update"/);
  assert.match(read('src/ImmoGR.tsx'), /data-testid="immogr-filter-added"/);
  assert.match(read('src/immogr/ManualCapture.tsx'), /!isNoListing\(value\)/);
});

test('a guest saving listing pages is not held to the chat limit', async () => {
  const used = [];
  const limiter = (name) => ({ limit: async ({ key }) => { used.push(name + ' ' + key.split(':')[0]); return { success: false }; } });
  const env = { GUEST_CHAT_LIMITER: limiter('chat'), IMMOGR_CAPTURE_LIMITER: limiter('capture') };
  const response = await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture', {
    method: 'POST', headers: { 'X-Mosaic-Guest': '1', 'Content-Type': 'application/json' }, body: '{}',
  }), env, { waitUntil() {} });
  assert.equal(response.status, 429);
  assert.deepEqual(used, ['capture capture']);
});

test('candidates read in pages of rows give the same cards as the Worker builds itself (D-IMMOGR-065)', async () => {
  const { collectCandidates } = await import('../src/immogr/candidates.ts');
  const { groupCandidateCards } = await import('../cloudflare/worker/immogr-fields.js');
  const { leadRowToCard } = await import('../cloudflare/worker/immogr-leads.js');
  const lead = (number, discovered) => ({ id: 'lead-' + number, canonical_url: 'https://flatfox.ch/en/flat/x/8660307' + number, title: '2.5 rooms, Kirchgasse ' + number + ', 7000 Chur', description: 'CHF 1500 per month', locality_id: 'chur', source_host: 'flatfox.ch', source_provider: 'public-web', discovered_at: discovered, last_seen_at: discovered, source_status: 'page_accessible', verification_status: 'unverified', extracted_json: '{}', evidence_json: '{}' });
  const rows = [lead(1, '2026-12-01'), lead(2, '2026-12-03'), lead(3, '2026-12-02')];
  const cards = await collectCandidates(async (offset) => ({ success: true, leads: rows.slice(offset, offset + 2), captures: [], nextOffset: offset + 2 < rows.length ? offset + 2 : null }));
  assert.deepEqual(cards, groupCandidateCards([rows[1], rows[2], rows[0]].map(leadRowToCard), []));
});

test('the candidate rows route returns bounded pages of the whole ledger', async () => {
  const bound = [];
  const saved = Array.from({ length: 130 }, (_, i) => ({ seq: i + 1, card_id: 'card-' + i, captured_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
  const DB = { prepare(sql) { return { bind(...values) { bound.push([sql.includes('immogr_captures') ? 'captures' : 'leads', ...values]); return { all: async () => ({ results: sql.includes('immogr_captures') ? saved.filter((row) => row.seq > values[0]) : values[1] ? [] : Array.from({ length: values[0] }, (_, i) => ({ id: 'lead-' + i })) }) }; } }; } };
  const read = async (offset) => (await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates?view=rows&offset=' + offset), { DB })).json();
  const first = await read(0);
  assert.equal(first.leads.length, 100);
  assert.equal(first.nextOffset, 100);
  assert.equal(first.captures.length, 100);
  const second = await read(100);
  assert.equal(second.nextOffset, null);
  assert.deepEqual(second.captures.map((row) => row.card_id), saved.slice(100).map((row) => row.card_id));
  assert.deepEqual(bound.at(-1), ['captures', 130], 'saved pages already read are not read from the database again');
  saved.push({ seq: 131, card_id: 'card-new', captured_at: '2026-12-02T00:00:00.000Z' });
  assert.equal((await read(100)).captures.at(-1).card_id, 'card-new', 'a page saved since then still arrives');
});

test('a registry page filtered by days returns only what was found in that time', async () => {
  const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString();
  const lines = [{ propertyId: 'old', evidence: [{ retrievedAt: day(30) }] }, { propertyId: 'new', evidence: [{ retrievedAt: day(2) }] }, { propertyId: 'seen-again', evidence: [{ retrievedAt: day(30) }, { retrievedAt: day(1) }] }].map((row) => JSON.stringify({ localityId: 'chur', displayName: row.propertyId, ...row })).join('\n') + '\n';
  const bytes = new TextEncoder().encode(lines);
  const RESULTS = { get: async (key, options) => ({ size: bytes.length, customMetadata: { sourceRepository: 'ecooorg/Mosaic-data', syncedAt: new Date().toISOString() }, text: async () => new TextDecoder().decode(options?.range ? bytes.slice(options.range.offset, options.range.offset + options.range.length) : bytes) }), put: async () => {} };
  const DB = { prepare: () => ({ all: async () => ({ results: [] }) }) };
  const read = async (query) => (await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/search-all?offset=0' + query, { method: 'POST', headers: { 'X-Mosaic-Guest': '1' }, body: '{}' }), { RESULTS, DB })).json();
  assert.deepEqual((await read('&days=7')).cards.map((card) => card.id), ['new']);
  assert.deepEqual((await read('')).cards.map((card) => card.id), ['old', 'new', 'seen-again']);
});

test('a screen in guest mode sends the guest marker once, not twice', async () => {
  const calls = [];
  const adapter = createCloudflareApiAdapter(async (url, init = {}) => { calls.push(new Headers(init.headers).get('x-mosaic-guest')); return new Response('{"success":true}'); });
  await adapter.fetch('/api/immogr/search-all?offset=0&days=7', { method: 'POST', headers: { 'X-Mosaic-Guest': '1' }, body: '{}' });
  assert.deepEqual(calls, ['1']);
});

test('an advertisement the Owner joined to a card stays that card', async () => {
  const { registryIndex, matchRegistry } = await import('../src/immogr/promotion.ts');
  const { listingKey } = await import('../cloudflare/worker/immogr-fields.js');
  const url = 'https://flatfox.ch/en/flat/x/86603999';
  const row = (propertyId, extra) => ({ propertyId, localityId: 'chur', address: 'Kirchgasse 1, 7000 Chur', rooms: 2.5, evidence: [{ url }], ...extra });
  const card = { id: 'lead-9', url, address: 'Kirchgasse 1, 7000 Chur', rooms: 2.5 };
  assert.deepEqual(matchRegistry(card, registryIndex([row('a'), row('b')])), { possible: true });
  assert.deepEqual(matchRegistry(card, registryIndex([row('a'), row('b', { mergedListings: [listingKey(url)] })])), { same: 'b' });
});

test('the candidate list is served from a ready copy until something is written (D-IMMOGR-073)', async () => {
  const objects = new Map();
  const RESULTS = {
    get: async (key) => { const item = objects.get(key); return item ? { text: async () => item.body, customMetadata: item.options?.customMetadata } : null; },
    put: async (key, body, options) => { objects.set(key, { body, options }); },
  };
  let title = 'first', reads = 0;
  const DB = { prepare: (sql) => ({ bind() { return this; }, run: async () => ({}), all: async () => {
    if (sql.startsWith('SELECT * FROM immogr_discovery_leads')) { reads += 1; return { results: [{ id: 'lead-1', title }] }; }
    return { results: sql.includes('immogr_captures') ? [] : [{ id: 'lead-1', canonical_url: 'https://www.homegate.ch/mieten/4003695726', title }] };
  } }) };
  const env = { DB, RESULTS, GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) } };
  const read = async () => (await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/candidates?view=rows&offset=0'), env)).json();
  assert.equal((await read()).leads[0].title, 'first');
  title = 'second';
  assert.equal((await read()).leads[0].title, 'first');
  assert.equal(reads, 1, 'looking again does not read the database');
  const saved = await worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/capture', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mosaic-Guest': '1' },
    body: JSON.stringify({ url: 'https://homegate.ch/rent/4003695726', title: 'Flat', text: 'Rent CHF 1,800 per month. 3.5 rooms. '.repeat(4) }),
  }), env, { waitUntil() {} });
  assert.equal(saved.status, 200);
  assert.equal((await read()).leads[0].title, 'second', 'a saved page shows at once');
  assert.equal(reads, 2);
  const stale = objects.get('immogr/ready/candidates-0.json');
  stale.options.customMetadata.builtAt = '0';
  await read();
  assert.equal(reads, 3, 'an old copy is rebuilt even without a write');
});
