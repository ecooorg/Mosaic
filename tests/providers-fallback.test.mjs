import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const client = fs.readFileSync(new URL('../src/ConversationScreens.tsx', import.meta.url), 'utf8');


test('P126.13: client retries automatically after a failed request', () => {
  assert.match(client, /autoRetriesRef/);
  assert.match(client, /retrying automatically/);
  assert.match(client, /autoRetriesRef\.current >= 3/);
});


