import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGitHubTaskRuntimeClient } from '../src/platform/githubTaskRuntime.ts';

test('reads private task metadata and verifies result asset checksum before parsing', async () => {
  const resultBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, taskId: 'task_result_1', taskType: 'chat.respond', createdAt: '2026-12-15T14:00:00.000Z', output: 'private result' }));
  const digest = 'sha256:' + createHash('sha256').update(resultBytes).digest('hex');
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/contents/users/42/tasks/task_result_1.json')) {
      const value = { schemaVersion: 1, taskId: 'task_result_1', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 654, resultSha256: digest };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/654')) {
      assert.equal(init.headers.Accept, 'application/octet-stream');
      return new Response(resultBytes, { status: 200 });
    }
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  const state = await client.getTask('task_result_1');
  assert.equal(state.status, 'succeeded');
  const result = await client.getResult('task_result_1');
  assert.equal(result.output, 'private result');
  assert.equal(calls.length, 3);
});

test('rejects a result asset whose digest differs from task metadata', async () => {
  const bytes = Buffer.from('tampered');
  const fetchImpl = async (url) => {
    if (String(url).includes('/contents/users/42/tasks/task_result_2.json')) {
      const value = { schemaVersion: 1, taskId: 'task_result_2', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 655, resultSha256: 'sha256:' + '0'.repeat(64) };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/655')) return new Response(bytes, { status: 200 });
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  await assert.rejects(() => client.getResult('task_result_2'), /integrity check failed/);
});

test('returns structured ImmoGR archive results only after checksum verification', async () => {
  const resultBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, taskId: 'task_immogr_1', taskType: 'immogr.locality-search', createdAt: '2026-12-15T14:00:00.000Z', output: 'ImmoGR archive search', externalSearchProvidersInvoked: false, data: { cards: [{ id: 'p1', title: 'Haus Test' }] } }));
  const digest = 'sha256:' + createHash('sha256').update(resultBytes).digest('hex');
  const fetchImpl = async (url) => {
    if (String(url).includes('/contents/users/42/tasks/task_immogr_1.json')) {
      const value = { schemaVersion: 1, taskId: 'task_immogr_1', ownerGitHubId: '42', revision: 0, idempotencyKey: 'stable-idempotency-123456', status: 'succeeded', fencingToken: 1, createdAt: '2026-12-15T14:00:00.000Z', updatedAt: '2026-12-15T14:00:01.000Z', lease: null, resultAssetId: 777, resultSha256: digest };
      return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
    }
    if (String(url).includes('/releases/assets/777')) return new Response(resultBytes, { status: 200 });
    throw new Error('Unexpected network request');
  };
  const client = createGitHubTaskRuntimeClient({ token: 'ghu_user', ownerGitHubId: '42', brokerUrl: 'https://broker.example', fetchImpl });
  const result = await client.getResult('task_immogr_1');
  assert.equal(result.taskType, 'immogr.locality-search');
  assert.equal(result.externalSearchProvidersInvoked, false);
  assert.equal(result.data.cards[0].id, 'p1');
});
