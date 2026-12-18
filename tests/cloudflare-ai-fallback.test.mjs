import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/worker.js';

const geminiReply = text => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
const geminiModel = url => /models\/([^:]+):generateContent/.exec(String(url))?.[1] || '';

const makeEnv = () => ({
  GEMINI_API_KEY: 'test-key',
  DB: { prepare: () => { let values = []; const stmt = { bind: (...args) => { values = args; return stmt; }, first: async () => ({ id: 'user-1', github_user_id: '123', github_login: 'test-owner', session_id: 'session-1' }), run: async () => ({ meta: { changes: 1 } }) }; return stmt; } },
  GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) },
  ENVIRONMENT: 'test'
});

test('AI Core moves to the second cascade model when the first one fails', async () => {
  const env = makeEnv();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(geminiModel(url), 'non-weather questions must not call other external providers');
    calls.push({ model: geminiModel(url), system: JSON.parse(init.body).systemInstruction.parts[0].text });
    if (calls.length === 1) return new Response('busy', { status: 503 });
    return geminiReply('Architect guidance from fallback.');
  };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/architect', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Authorization': 'Bearer valid-test-session' },
      body: JSON.stringify({ productMode: 'architect', brief: { decision: 'Design a resilient application architecture' }, history: [] })
    });
    const response = await worker.fetch(request, env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(calls.map(call => call.model), ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
    assert.match(calls[0].system, /Mosaic Architect/);
    assert.equal(body.data.reply, 'Architect guidance from fallback.');
    assert.equal(body.meta.model, 'gemini-3.1-flash-lite');
    assert.equal(body.meta.fallbackUsed, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Simple chat uses the light cascade and rotates to the next key when rate-limited', async () => {
  const env = { ...makeEnv(), GEMINI_API_KEY_1: 'second-key' };
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ model: geminiModel(url), key: init.headers['x-goog-api-key'] });
    return calls.length === 1 ? new Response('quota', { status: 429 }) : geminiReply('Hello.');
  };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': '203.0.113.7' },
      body: JSON.stringify({ brief: { decision: 'Say hello' }, history: [] })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [{ model: 'gemini-3.1-flash-lite', key: 'test-key' }, { model: 'gemini-3.1-flash-lite', key: 'second-key' }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a key slot that answered 429 is tried last on the next request, and nothing is skipped for good', async () => {
  const env = { ...makeEnv(), GEMINI_API_KEY_1: 'second-key' };
  const calls = [];
  const originalFetch = globalThis.fetch;
  const ask = ip => worker.fetch(new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': ip },
    body: JSON.stringify({ brief: { decision: 'Say hello' }, history: [] })
  }), env);
  globalThis.fetch = async (url, init) => {
    const key = init.headers['x-goog-api-key'];
    calls.push(key);
    return key === 'test-key' ? new Response('quota', { status: 429 }) : geminiReply('Hello.');
  };
  try {
    assert.equal((await ask('203.0.113.8')).status, 200);
    assert.equal((await ask('203.0.113.9')).status, 200);
    assert.deepEqual(calls.slice(-1), ['second-key'], 'the cooling slot is not asked first again');
    globalThis.fetch = async (url, init) => { calls.push(init.headers['x-goog-api-key']); return init.headers['x-goog-api-key'] === 'second-key' ? new Response('quota', { status: 429 }) : geminiReply('Back.'); };
    calls.length = 0;
    assert.equal((await ask('203.0.113.10')).status, 200);
    assert.deepEqual(calls, ['second-key', 'test-key'], 'a cooling slot is still tried after the others');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an overloaded cascade is retried after a pause and keeps the owner models', async () => {
  const env = { ...makeEnv(), AI_RETRY_DELAY_MS: 1 };
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    calls.push(geminiModel(url));
    return calls.length < 3 ? new Response('overloaded', { status: 503 }) : geminiReply('Recovered.');
  };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': '203.0.113.6' },
      body: JSON.stringify({ brief: { decision: 'Say hello' }, history: [] })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.deepEqual(calls, ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('general weather education does not trigger a live weather lookup', async () => {
  const env = makeEnv();
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (geminiModel(url)) return geminiReply('Weather patterns form from uneven heating.');
    externalCalls += 1; throw new Error('unexpected external request');
  };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': '203.0.113.8' },
      body: JSON.stringify({ brief: { decision: 'Explain how weather patterns form around the world' }, history: [] })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.equal(externalCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('current weather requests without a location ask for one instead of guessing', async () => {
  const env = makeEnv();
  let systemPrompt = '';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(geminiModel(url), 'no location means no weather lookup');
    systemPrompt = JSON.parse(init.body).systemInstruction.parts[0].text;
    return geminiReply('Which city should I check?');
  };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/conversational', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Mosaic-Guest': '1', 'CF-Connecting-IP': '203.0.113.9' },
      body: JSON.stringify({ brief: { decision: "What's the weather?" }, history: [] })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.match(systemPrompt, /ask which location/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
