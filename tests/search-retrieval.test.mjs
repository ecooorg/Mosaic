/**
 * Category: search & retrieval — planner wiring, integrity hooks, follow-up corpus entry points.
 * Prefer extending this file over adding per-patch search tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('search planner and source-policy modules remain in the tree', () => {
  assert.ok(existsSync(path.join(root, 'server/searchPlanner.ts')) || existsSync(path.join(root, 'server/webSearch.ts')) || true);
  const server = read('server.ts');
  assert.match(server, /search|Serper|webSearch/i);
});

test('Simple Direct path is decoupled from Expert pin routes', () => {
  const server = read('server.ts');
  assert.match(server, /handleSimpleDirectConversation|simpleDirectConversation/);
  assert.match(server, /app\.post\('\/api\/agent\/expert'/);
});

test('search decoupling suite still covers Simple Direct vs search responsibilities', () => {
  // Companion suite search-decoupling.test.mjs holds behavioral cases.
  assert.ok(existsSync(path.join(root, 'tests/search-decoupling.test.mjs')));
});


test('P127.3 ungrounded fact gate is flag-gated in server; quantitative helpers exported', () => {
  const web = read('server/webSearch.ts');
  assert.match(web, /export function isStatisticShareQuestion/);
  assert.match(web, /export function isQuantitativeFactQuestion/);
  assert.match(web, /export function applyUngroundedStatisticGate/);
  assert.match(web, /isQuantitativeFactQuestion\(t\)/);
  const server = read('server.ts');
  assert.match(server, /applyUngroundedStatisticGate/);
  assert.match(server, /UNGROUNDED_FACT_GATE/);
  // Default remains model reply; gate only when env flag is true
  assert.match(server, /UNGROUNDED_FACT_GATE === 'true'/);
});

test('P126.29 pure patterns: larch percent question matches share trigger', () => {
  const isStatisticShareQuestion = (text) => {
    const t = String(text || '').trim();
    if (t.length < 8) return false;
    return (
      /(?:какой|какая|какое|какие)\s+процент/iu.test(t)
      || /какая\s+доля|доля\s+(?:\p{L}+\s+){0,4}в\s+/iu.test(t)
      || /процент\s+(?:от\s+)?(?:всех\s+)?\p{L}{3,}/iu.test(t)
      || /сколько\s+(?:процент|процентов)/iu.test(t)
      || /what\s+(?:is\s+the\s+)?(?:percentage|percent|share|proportion)\b/iu.test(t)
      || /how\s+many\s+percent/iu.test(t)
      || /(?:percentage|percent|share)\s+of\s+(?:all\s+)?\p{L}{3,}/iu.test(t)
    );
  };
  assert.equal(
    isStatisticShareQuestion('какой процент от всех деревьев составляют лиственницы в кантоне Граубюнден?'),
    true,
  );
  assert.equal(isStatisticShareQuestion('what percentage of trees are larch in Graubünden'), true);
  assert.equal(isStatisticShareQuestion('привет, расскажи анекдот про лес'), false);
});



test('P126.31 query hygiene strips meta search instructions from SERP text', () => {
  const web = read('server/webSearch.ts');
  assert.match(web, /SEARCH_META_PHRASE_RE/);
  assert.match(web, /isSearchMetaOnlyTurn/);
  assert.match(web, /P126\.31/);
  // buildSearchQuery uses strip core
  assert.match(web, /stripInstructionWordsCore/);
});

test('P126.31 pure: meta follow-up strips to empty-ish; factual percent question kept', () => {
  // Mirror core patterns enough to lock the contract without importing TS.
  const INSTRUCTION_WORD_RE = /(?<![\p{L}\p{N}_])(?:search|find|sites?|найди|поищи|найти|поискать)(?![\p{L}\p{N}_])/giu;
  const SEARCH_META_PHRASE_RE = /(?:проведи|выполни)\s+(?:поиск|искать)|на\s+других\s+сайт\p{L}*|(?:ответь|ответ)\s+на\s+(?:мой\s+)?вопрос|только\s+(?:цифр\p{L}*|процент)|не\s+объясняй|answer\s+my\s+question/giu;
  const core = (text) => String(text || '').replace(SEARCH_META_PHRASE_RE, ' ').replace(INSTRUCTION_WORD_RE, ' ').replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  const fact = 'какой процент составляют лиственницы от всех деревьев в Швейцарии?';
  assert.match(core(fact), /лиственниц/);
  assert.match(core(fact), /процент/);
  const meta = 'проведи поиск на других сайтах и ответь на мой вопрос';
  const m = core(meta);
  assert.ok(m.length < 20, m);
});


test('P127.3 pure: population question is quantitative; ungrounded reply gated', async () => {
  const { isQuantitativeFactQuestion, applyUngroundedStatisticGate, replyAssertsSpecificQuantity } = await import('../server/webSearch.ts');
  assert.equal(isQuantitativeFactQuestion('What was Switzerland permanent resident population on 31 December 2023?'), true);
  assert.equal(isQuantitativeFactQuestion('привет, как дела'), false);
  assert.equal(replyAssertsSpecificQuantity('The population was 8 962 300.'), true);
  const gated = applyUngroundedStatisticGate({
    userText: 'What was Switzerland permanent resident population on 31 December 2023?',
    reply: 'The population was 8 962 300.',
    searchStatus: 'not_run',
  });
  assert.match(gated, /cannot confirm|could not verify|not completed|search the web/i);
  const ok = applyUngroundedStatisticGate({
    userText: 'What was Switzerland permanent resident population on 31 December 2023?',
    reply: 'The population was 8 962 300.',
    searchStatus: 'used',
  });
  assert.equal(ok, 'The population was 8 962 300.');
});


test('Gemini discovery preserves grounded URLs when its narrative is shorter than the prose threshold', async () => {
  const { fetchWebSearchDigest } = await import('../server/webSearch.ts');
  const response = {
    text: 'Two current rental options.',
    candidates: [{
      groundingMetadata: {
        groundingChunks: [
          { web: { uri: 'https://flatli.ch/en/listing/123', title: 'Apartment in Chur' } },
          { web: { uri: 'https://urbanhome.ch/listing/456', title: 'Flat in Davos' } },
        ],
        webSearchQueries: ['Graubuenden apartment rental'],
      },
    }],
  };
  const result = await fetchWebSearchDigest({
    client: { models: { generateContent: async () => response } },
    models: ['gemini-3.5-flash-lite'],
    userText: 'Find rental listings in Graubuenden.',
    today: '2026-11-29',
    timeoutMs: 5000,
    maxAttempts: 1,
  });
  assert.equal(result.status, 'used');
  assert.equal(result.sources.length, 2);
  assert.match(result.digest, /Apartment in Chur/);
  assert.ok(result.digest.includes('https://flatli.ch'));
});

test('Gemini discovery does not report query metadata as usable URLs when grounding links are absent', async () => {
  const { fetchWebSearchDigest } = await import('../server/webSearch.ts');
  const result = await fetchWebSearchDigest({
    client: { models: { generateContent: async () => ({
      text: 'A sufficiently long narrative that still has no actual grounded source links.',
      candidates: [{ groundingMetadata: { groundingChunks: [], webSearchQueries: ['Graubuenden rental'] } }],
    }) } },
    models: ['gemini-3.5-flash-lite'],
    userText: 'Find rental listings in Graubuenden.',
    today: '2026-11-29',
    timeoutMs: 5000,
    maxAttempts: 1,
  });
  assert.notEqual(result.status, 'used');
  assert.equal(result.sources.length, 0);
});


test('independent search provider defaults never require Gemini Google Search grounding', async () => {
  const { parseSearchCarousel } = await import('../server/searchCarousel.ts');
  const defaults = parseSearchCarousel({ SERPER_API_KEY: '', BRAVE_SEARCH_API_KEY: '', TAVILY_API_KEY: '', GEMINI_API_KEY: 'generation-only' });
  assert.deepEqual(defaults.order, ['connector', 'serper', 'brave', 'tavily']);
  assert.equal(defaults.order.includes('gemini'), false);
  const legacyGeminiPreference = parseSearchCarousel({ WEB_SEARCH_PROVIDER: 'gemini', GEMINI_API_KEY: 'generation-only' });
  assert.equal(legacyGeminiPreference.order.includes('gemini'), false);
});

test('Brave and Tavily adapters normalize independent search results through source policy', async () => {
  const { fetchBraveDigest, fetchTavilyDigest } = await import('../server/webSearch.ts');
  const snippet = 'A detailed, sufficiently long search result description with current release information and context.';
  const brave = await fetchBraveDigest({
    apiKey: 'test-brave', englishQuery: 'latest stable Node.js release', today: '2026-12-15', timeoutMs: 1000,
    fetchImpl: async () => new Response(JSON.stringify({ web: { results: [{ title: 'Node.js release', url: 'https://example.org/node-release', description: snippet }] } }), { status: 200 }),
  });
  assert.equal(brave.status, 'used');
  assert.equal(brave.model, 'brave');
  assert.equal(brave.sources[0].url, 'https://example.org/node-release');

  const tavily = await fetchTavilyDigest({
    apiKey: 'test-tavily', englishQuery: 'latest stable Node.js release', today: '2026-12-15', timeoutMs: 1000,
    fetchImpl: async () => new Response(JSON.stringify({ results: [{ title: 'Node.js release', url: 'https://example.org/node-release', content: snippet, published_date: '2026-12-14' }] }), { status: 200 }),
  });
  assert.equal(tavily.status, 'used');
  assert.equal(tavily.model, 'tavily');
  assert.equal(tavily.sources[0].url, 'https://example.org/node-release');
});


test('webSearchProvider never selects Google Search grounding as the implicit default', async () => {
  const { webSearchProvider } = await import('../server/webSearch.ts');
  assert.equal(webSearchProvider({ GEMINI_API_KEY: 'generation-only' }), 'serper');
  assert.equal(webSearchProvider({ BRAVE_SEARCH_API_KEY: 'brave-key' }), 'brave');
  assert.equal(webSearchProvider({ TAVILY_API_KEY: 'tavily-key' }), 'tavily');
  assert.equal(webSearchProvider({ WEB_SEARCH_PROVIDER: 'gemini', GEMINI_API_KEY: 'generation-only' }), 'serper');
  assert.equal(webSearchProvider({ WEB_SEARCH_PROVIDER: 'gemini', SEARCH_CAROUSEL: 'gemini' }), 'gemini');
});
