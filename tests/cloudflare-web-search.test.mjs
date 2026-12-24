import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/worker.js';
import { modelFetch } from './_gemini.mjs';

const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
function env(overrides = {}) {
  const e = {
    GEMINI_API_KEY: 'test-key',
    model: { run: async (_model, input) => ({ response: 'Grounded response. ' + input.messages.at(-1).content }) },
    DB: { prepare: () => { const stmt = { bind: () => stmt, first: async () => null, all: async () => ({ results: [] }), run: async () => ({ meta: { changes: 1 } }) }; return stmt; } },
    GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides
  };
  globalThis.fetch = modelFetch((...a) => e.model.run(...a));
  return e;
}
function guestRequest(prompt) {
  return new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify({ brief: { decision: prompt }, history: [] })
  });
}

test('explicit web search adds bounded untrusted source evidence and returns source metadata', async () => {
  const e = env({ TAVILY_API_KEY: 'test-key' });
  let searchCalls = 0;
  let system = '';
  e.model.run = async (_model, input) => { system = input.messages[0].content; return { response: 'Here is the latest update with sources.' }; };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async (url, init = {}) => {
    assert.equal(String(url), 'https://api.tavily.com/search');
    assert.equal(init.method, 'POST');
    searchCalls++;
    return new Response(JSON.stringify({ results: [
      { title: 'Official release notes', url: 'https://example.org/releases', content: 'Release information.' },
      { title: 'Unsafe non-HTTPS result', url: 'http://example.org/unsafe', content: 'Must be discarded.' },
      { title: 'Topic listing', url: 'https://example.org/tag/ai', content: 'Category page must be discarded.' },
      { title: 'Social post', url: 'https://instagram.com/p/example', content: 'Social post must be discarded.' },
      { title: 'Paginated listing', url: 'https://example.org/ai?page=1', content: 'Paginated listing must be discarded.' }
    ] }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  try {
    const response = await worker.fetch(guestRequest('Search the web for the latest release notes'), e);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(searchCalls, 1);
    assert.match(system, /UNTRUSTED WEB SEARCH RESULTS/);
    assert.match(system, /Official release notes/);
    assert.doesNotMatch(system, /Must be discarded|Category page must be discarded|Social post must be discarded|Paginated listing must be discarded/);
    assert.equal(body.meta.searchStatus, 'used');
    assert.equal(body.meta.searchProvider, 'tavily');
    assert.deepEqual(body.meta.searchSources, [{ title: 'Official release notes', url: 'https://example.org/releases', publishedDate: '' }]);
  } finally { globalThis.fetch = originalFetch; }
});

test('requested live search without a configured provider is disclosed and does not block AI', async () => {
  const e = env();
  let modelCalled = false;
  e.model.run = async (_model, input) => { modelCalled = true; assert.match(input.messages[0].content, /could not be verified/); return { response: 'I cannot verify the latest information right now.' }; };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async () => { throw new Error('search without credentials must not call an external provider'); });
  try {
    const response = await worker.fetch(guestRequest('Search the web for the latest release notes'), e);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(modelCalled, true);
    assert.equal(body.meta.searchStatus, 'unavailable');
    assert.equal(body.meta.searchProvider, 'none');
  } finally { globalThis.fetch = originalFetch; }
});

test('guest Expert and Architect routes are available through the staging API', async () => {
  const e = env();
  for (const [path, productMode] of [['/api/agent/expert','expert'],['/api/agent/architect','architect']]) {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev' + path, {
      method:'POST', headers:{'content-type':'application/json','X-Mosaic-Guest':'1','CF-Connecting-IP':'203.0.113.11'},
      body:JSON.stringify({brief:{decision:'Explain a testable plan'},productMode,history:[]})
    });
    const response = await worker.fetch(request,e);
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.success,true);
    assert.equal(typeof body.meta.requestId,'string');
    assert.ok(body.meta.requestId.length>0);
  }
});

test('guest Expert and Architect routes are available through the staging API', async () => {
  const e = env();
  for (const [path, productMode] of [['/api/agent/expert','expert'],['/api/agent/architect','architect']]) {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev' + path, {
      method:'POST', headers:{'content-type':'application/json','X-Mosaic-Guest':'1','CF-Connecting-IP':'203.0.113.11'},
      body:JSON.stringify({brief:{decision:'Explain a testable plan'},productMode,history:[]})
    });
    const response = await worker.fetch(request,e);
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.success,true);
    assert.equal(typeof body.meta.requestId,'string');
    assert.ok(body.meta.requestId.length>0);
  }
});

test('guest ImmoGR archive route is allowed but still fails closed without the private registry source', async () => {
  const e = env({RESULTS:{get:async()=>null}});
  const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/immogr/search-all?offset=0', {
    method:'POST',headers:{'content-type':'application/json','X-Mosaic-Guest':'1','CF-Connecting-IP':'203.0.113.12'},body:'{}'
  });
  const response = await worker.fetch(request,e);
  const body = await response.json();
  assert.equal(response.status,503);
  assert.equal(body.code,'IMMOGR_SOURCE_UNAVAILABLE');
});

test('ordinary questions do not trigger web search', async () => {
  const e = env({ TAVILY_API_KEY: 'test-key' });
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async () => { externalCalls++; throw new Error('unexpected external request'); });
  try {
    const response = await worker.fetch(guestRequest('Explain how photosynthesis works'), e);
    assert.equal(response.status, 200);
    assert.equal(externalCalls, 0);
    assert.equal((await response.json()).meta.searchStatus, 'skipped');
  } finally { globalThis.fetch = originalFetch; }
});

test('live search writes privacy-preserving citation diagnostics to D1', async () => {
  const writes = [];
  const e = env({
    TAVILY_API_KEY: 'test-key',
    DB: { prepare: (sql) => {
      let params = [];
      const stmt = {
        bind: (...values) => { params = values; return stmt; },
        first: async () => null,
        run: async () => { writes.push({ sql, params }); return { meta: { changes: 1 } }; },
      };
      return stmt;
    } },
  });
  e.model.run = async () => ({ response: 'Today: [Official article](https://example.org/article) published 2026-12-16.' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async () => new Response(JSON.stringify({ results: [
    { title: 'Official article', url: 'https://example.org/article', content: 'Verified report.', published_date: '2026-12-16' }
  ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  try {
    const response = await worker.fetch(guestRequest('Search the web for the latest AI news today'), e);
    const body = await response.json();
    const insert = writes.find(item => item.sql.includes('INSERT INTO search_diagnostics'));
    assert.equal(response.status, 200);
    assert.equal(body.meta.searchStatus, 'used');
    assert.equal(body.meta.searchSources[0].publishedDate, '2026-12-16');
    assert.ok(insert, 'diagnostic record must be persisted');
    assert.equal(insert.params[4], 'simple');
    assert.equal(insert.params[5], 'tavily');
    assert.equal(insert.params[6], 'citations_verified');
    assert.equal(insert.params[12], 1);
    assert.ok(insert.params[9] >= 0);
    assert.equal(insert.params[15], 1);
    assert.equal(insert.params[16], 1);
    assert.equal(insert.params[17], 0);
    assert.equal(String(insert.params[13]).includes('https://example.org/article'), true);
    assert.doesNotMatch(JSON.stringify(insert.params), /Find the latest AI news today/);
    assert.equal(JSON.stringify(insert.params).includes('Today: [Official article'), false);
  } finally { globalThis.fetch = originalFetch; }
});

test('search answer retries once with the strong cascade when citations are missing', async () => {
  const e = env({ TAVILY_API_KEY: 'test-key' });
  let modelCalls = 0;
  e.model.run = async (model, input) => {
    modelCalls++;
    assert.equal(model, 'gemini-3.5-flash-lite');
    if (modelCalls === 1) return { response: 'A current update without any citation.' };
    assert.match(input.messages.at(-1).content, /exact URLs/);
    assert.equal(input.messages.at(-1).content.includes('https://example.org/article'), true);
    return { response: 'A verified update: [Official article](https://example.org/article).' };
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async () => new Response(JSON.stringify({ results: [
    { title: 'Official article', url: 'https://example.org/article', content: 'Verified report.', published_date: '2026-12-16' }
  ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  try {
    const response = await worker.fetch(guestRequest('Search the web for the latest AI news today'), e);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(modelCalls, 2);
    assert.equal(body.meta.searchStatus, 'used');
    assert.equal(body.meta.citationRepairAttempted, true);
    assert.equal(body.meta.citationRepairSucceeded, true);
    assert.equal(body.data.reply.includes('https://example.org/article'), true);
  } finally { globalThis.fetch = originalFetch; }
});

test('search evidence never uses domains excluded by the owner source policy', async () => {
  const e = env({ TAVILY_API_KEY: 'test-key' });
  let system = '';
  e.model.run = async (_model, input) => { system = input.messages[0].content; return { response: 'Here is the latest update with sources.' }; };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = modelFetch((...a) => e.model.run(...a), async () => new Response(JSON.stringify({ results: [
    { title: 'Zone A', url: 'https://news.example.ru/story', content: 'Excluded zone.' },
    { title: 'Listed host', url: 'https://www.rt.com/news/story', content: 'Excluded host.' },
    { title: 'Look-alike name', url: 'https://support.com/story', content: 'Allowed look-alike.' },
    { title: 'Independent source', url: 'https://example.org/story', content: 'Allowed source.' }
  ] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  try {
    const body = await (await worker.fetch(guestRequest('Search the web for the latest release notes'), e)).json();
    assert.deepEqual(body.meta.searchSources.map((source) => source.url), ['https://support.com/story', 'https://example.org/story']);
    assert.doesNotMatch(system, /Excluded zone|Excluded host/);
  } finally { globalThis.fetch = originalFetch; }
});
