import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../cloudflare/worker/worker.js';
import { createCloudflareApiAdapter } from '../src/platform/cloudflareApiAdapter.ts';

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
