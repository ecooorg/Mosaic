import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QUOTA_COOLDOWN_MS, TRANSIENT_COOLDOWN_MS, GeminiKeyPool, callWithKeyPool, PoolExhaustedError } from '../server/geminiKeyPool.ts';
import { SearchCircuitBreaker } from '../server/searchCarousel.ts';
import { createOpenAICompatibleAdapter } from '../server/openaiCompatAdapter.ts';

const server = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../src/ConversationScreens.tsx', import.meta.url), 'utf8');

test('P126.13: quota pauses never exceed one minute (minute quotas only)', () => {
  assert.ok(QUOTA_COOLDOWN_MS <= 60_000 && TRANSIENT_COOLDOWN_MS <= 60_000);
  const b = new SearchCircuitBreaker();
  b.failure('gemini', 'hard', 0);
  assert.equal(b.isOpen('gemini', 61_000), false);
  for (const name of ['MODEL_COOLDOWN_429_MS', 'MODEL_COOLDOWN_QUOTA_MS']) {
    const m = server.match(new RegExp(`const ${name} = ([^;]+);`));
    assert.ok(m && eval(m[1]) <= 60_000, name);
  }
});

test('P126.13: Serper is not disabled by a slow planner (threshold is not 8 s)', () => {
  assert.match(server, /const SERPER_MIN_REMAINING_MS = 3_000;/);
  assert.doesNotMatch(server, /< 8_000\) \{\s*console\.warn\(JSON\.stringify\(\{ type: 'web_search_skipped'/);
  assert.doesNotMatch(server, /deadlineAt - Date\.now\(\) < 8_000 \? 'request_deadline' : \(serperKey/);
});

test('P126.13: Simple Direct falls back to other providers on any Gemini failure', () => {
  assert.match(server, /\}, generateDirectWithFallback\);/);
  const fn = server.match(/async function generateDirectWithFallback[\s\S]*?\n}\n/)?.[0] || '';
  assert.match(fn, /await generateGeminiPassThrough\(/);
  assert.match(fn, /externalTextFallback\(/);
  assert.match(fn, /throw error/);
});

test('P126.13: Expert reaches external providers when all Gemini models are cooling down', () => {
  assert.match(server, /coolingError = new GeminiQuotaError\(\); break;/);
  assert.match(server, /coolingError = new GeminiUnavailableError\(/);
  const iFallback = server.indexOf('// P126.13: alternative providers are always tried');
  const iThrow = server.indexOf('if (coolingError) throw coolingError;');
  assert.ok(iFallback > 0 && iThrow > iFallback, 'fallback must run before the cooling error is thrown');
  assert.doesNotMatch(server, /ENABLE_EXTERNAL_MODEL_FALLBACK === 'true' && !byokKey && !opts\?\.extraParts/);
});

test('P126.13: client retries automatically after a failed request', () => {
  assert.match(client, /autoRetriesRef/);
  assert.match(client, /retrying automatically/);
  assert.match(client, /autoRetriesRef\.current >= 3/);
});

test('Gemini quota cooldown is isolated per project key and never parks a model globally', async () => {
  const slots = Array.from({ length: 4 }, (_, slot) => ({ slot, envName: `GEMINI_API_KEY_${slot}`, key: `independent-project-${slot}` }));
  const pool = new GeminiKeyPool(slots);
  const quotaError = Object.assign(new Error('RESOURCE_EXHAUSTED: quota exceeded'), { status: 429 });
  await assert.rejects(
    callWithKeyPool({ pool, model: 'gemini-3.5-flash-lite', maxKeyAttempts: 1, now: () => 10, call: async () => { throw quotaError; } }),
    PoolExhaustedError,
  );
  assert.equal(pool.slotsFor('gemini-3.5-flash-lite', 10).length, 3, 'one project quota must cool only its own slot/model pair');
  assert.equal(pool.slotsFor('gemini-3.1-flash-lite', 10).length, 4, 'a quota on one model must not cool the same keys on another model');
  await assert.rejects(
    callWithKeyPool({ pool, model: 'gemini-3.5-flash-lite', now: () => 10, call: async () => { throw quotaError; } }),
    (error) => error instanceof PoolExhaustedError && error.attempted === 3,
  );
  assert.equal(pool.snapshot(10).cooledPairs, 4);
});

test('Gemini pool defaults to trying every configured project key', async () => {
  const slots = Array.from({ length: 7 }, (_, slot) => ({ slot, envName: `GEMINI_API_KEY_${slot}`, key: `project-key-${slot}` }));
  const pool = new GeminiKeyPool(slots);
  const quotaError = Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 });
  await assert.rejects(
    callWithKeyPool({ pool, model: 'gemini-3.5-flash-lite', now: () => 1, call: async () => { throw quotaError; } }),
    (error) => error instanceof PoolExhaustedError && error.attempted === 7,
  );
});


test('Groq OpenAI-compatible adapter uses max_completion_tokens', async () => {
  let sent;
  const adapter = createOpenAICompatibleAdapter({
    providerId: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKey: 'test-key',
    fetchImpl: async (_url, init) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { content: '{"pong":true}' } }],
        usage: { prompt_tokens: 2, completion_tokens: 2 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  const result = await adapter.call({
    requestId: 'groq-adapter-test', modelId: 'openai/gpt-oss-120b',
    system: '', prompt: 'Return JSON {"pong":true}.', json: true, maxOutputTokens: 64, metadata: {},
  }, { timeoutMs: 1000 });
  assert.equal(result.status, 'ok');
  assert.equal(sent.max_completion_tokens, 64);
  assert.equal(sent.max_tokens, undefined);
});
