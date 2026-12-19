import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Dialogues are copied to the server and restored when a browser lacks them', async () => {
  const stored = new Map();
  globalThis.fetch = async (url, init = {}) => {
    const reply = (data, ok = true) => ({ ok, json: async () => ({ success: ok, data }) });
    if (url === '/api/conversations') return reply([...stored.values()].map((v) => ({ id: v.id, workspace: v.workspace, title: v.title, updated_at: v.updatedAt })));
    const id = decodeURIComponent(String(url).replace('/api/conversations/', ''));
    if (init.method === 'PUT') { const body = JSON.parse(init.body); stored.set(id, { id, ...body }); return reply({ saved: true }); }
    return reply(stored.get(id));
  };
  const { pushDecisions, pullMissingDecisions } = await import('../src/conversationSync.ts');
  const simple = { id: 'd1', title: 'Weather', createdAt: 1, updatedAt: 10, stepHistory: [], options: [], redTeam: [], evidence: [], step: 'BRIEF', workspace: 'simple' };
  await pushDecisions([simple]);
  assert.equal(stored.get('d1').workspace, 'simple');
  stored.get('d1').updatedAt = 10;
  await pushDecisions([simple]); // unchanged: no second upload
  const back = await pullMissingDecisions(new Set());
  assert.equal(back.length, 1);
  assert.equal(back[0].id, 'd1');
  assert.deepEqual(await pullMissingDecisions(new Set(['d1'])), []);
});

test('Server routes and table for dialogue copies exist and are owner-scoped', () => {
  const worker = readFileSync(new URL('../cloudflare/worker/worker.js', import.meta.url), 'utf8');
  assert.match(worker, /async function handleConversations/);
  assert.match(worker, /WHERE owner_id=\? AND id=\?/);
  assert.match(worker, /\.bind\(id,user\.id,workspace,title/);
  assert.match(readFileSync(new URL('../cloudflare/worker/migrations/0007_conversations.sql', import.meta.url), 'utf8'), /PRIMARY KEY \(owner_id, id\)/);
});
