import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker/worker.js';

const makeEnv = () => ({
  AI: { run: async () => ({ response: 'Fallback answer.' }) },
  DB: { prepare: () => { let values = []; const stmt = { bind: (...args) => { values = args; return stmt; }, first: async () => ({ id: 'user-1', github_user_id: '123', github_login: 'test-owner', session_id: 'session-1' }), run: async () => ({ meta: { changes: 1 } }) }; return stmt; } },
  GUEST_CHAT_LIMITER: { limit: async () => ({ success: true }) },
  ENVIRONMENT: 'test'
});

test('AI Core uses the alternate configured model when the primary model fails', async () => {
  const env = makeEnv();
  const calls = [];
  env.AI.run = async (model, input) => {
    calls.push({ model, system: input.messages[0].content });
    if (calls.length === 1) throw Object.assign(new Error('temporary provider outage'), { status: 503 });
    return { response: 'Architect guidance from fallback.' };
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('non-weather questions must not call external providers'); };
  try {
    const request = new Request('https://mosaic-api-staging.ecooorg.workers.dev/api/agent/architect', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Authorization': 'Bearer valid-test-session' },
      body: JSON.stringify({ productMode: 'architect', brief: { decision: 'Design a resilient application architecture' }, history: [] })
    });
    const response = await worker.fetch(request, env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].model, '@cf/google/gemma-4-26b-a4b-it');
    assert.equal(calls[1].model, '@cf/ibm-granite/granite-4.0-h-micro');
    assert.match(calls[0].system, /Mosaic Architect/);
    assert.equal(body.data.reply, 'Architect guidance from fallback.');
    assert.equal(body.meta.model, '@cf/ibm-granite/granite-4.0-h-micro');
    assert.equal(body.meta.fallbackUsed, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('general weather education does not trigger a live weather lookup', async () => {
  const env = makeEnv();
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { externalCalls += 1; throw new Error('unexpected external request'); };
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
  env.AI.run = async (_model, input) => {
    systemPrompt = input.messages[0].content;
    return { response: 'Which city should I check?' };
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('no location means no weather lookup'); };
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
