import test from 'node:test';
import assert from 'node:assert/strict';
import { runOpenAiLiveSmoke } from '../scripts/openai-live-smoke.mjs';

test('skips OpenAI cleanly when no API key is configured', async () => {
  const result = await runOpenAiLiveSmoke({ apiKey: '' });
  assert.deepEqual(result, { status: 'not_configured' });
});

test('uses Responses API with storage disabled and returns only safe status metadata', async () => {
  let request;
  const result = await runOpenAiLiveSmoke({
    apiKey: 'test-secret',
    model: 'gpt-6-luna',
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return Response.json({ id: 'resp_test', status: 'completed', output: [{ type: 'message' }] });
    },
  });
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.options.headers.Authorization, 'Bearer test-secret');
  assert.equal(request.body.model, 'gpt-6-luna');
  assert.equal(request.body.store, false);
  assert.equal(result.status, 'pass');
  assert.equal(Object.hasOwn(result, 'output'), false);
});

test('rejects invalid model identifiers before making a request', async () => {
  await assert.rejects(
    () => runOpenAiLiveSmoke({ apiKey: 'test-secret', model: 'https://attacker.invalid', fetchImpl: async () => { throw new Error('must not call'); } }),
    { code: 'INVALID_MODEL_ID' },
  );
});

test('returns sanitized HTTP error metadata without provider body content', async () => {
  await assert.rejects(
    () => runOpenAiLiveSmoke({
      apiKey: 'test-secret',
      fetchImpl: async () => Response.json({ error: { type: 'invalid_api_key', message: 'sensitive details' } }, { status: 401 }),
    }),
    (error) => error.code === 'OPENAI_HTTP_401' && error.providerErrorType === 'invalid_api_key' && !error.message.includes('sensitive'),
  );
});
