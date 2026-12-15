import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGitHubDatasetClient } from '../src/platform/githubDatasetClient.ts';

const latest = { schemaVersion: 1, kind: 'mosaic.private.dataset.latest', status: 'verified_private_bundle', manifestPath: 'migration/source-postgres/run-1-1.json', exportRunId: '1' };
const rows = [{ bfs_id: 1, name: 'Commune' }, { bfs_id: 2, name: 'Town' }];
const bytes = Buffer.from(rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
const sha = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const manifest = {
  schemaVersion: 1, kind: 'mosaic.private.dataset.manifest', status: 'preserved_pending_runtime_import',
  release: { tag: 'mosaic-data-migration-1-1', id: 1, draft: true, private: true },
  tables: {
    immogr_communes: { rows: 2, classification: 'PUBLIC_REFERENCE', key: ['bfs_id'], assetId: 11, sizeBytes: bytes.length, sha256: sha },
    immogr_localities: { rows: 0, classification: 'INTERNAL_CONFIGURATION', key: ['locality_id'], assetId: 12, sizeBytes: 0, sha256: 'sha256:' + '0'.repeat(64) },
    immogr_properties: { rows: 1, classification: 'RESTRICTED_PERSONAL_DATA', key: ['locality_name', 'property_key'], assetId: 13, sizeBytes: 1, sha256: 'sha256:' + '0'.repeat(64) },
  },
};
function contents(value) {
  return new Response(JSON.stringify({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') }), { status: 200 });
}

test('loads the latest private dataset and validates asset checksum, count and stable keys', async () => {
  const calls = [];
  const client = createGitHubDatasetClient({ token: 'ghu_user', ownerGitHubId: '42', fetchImpl: async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/contents/migration/source-postgres/latest.json')) return contents(latest);
    if (String(url).includes('/contents/migration/source-postgres/run-1-1.json')) return contents(manifest);
    if (String(url).includes('/releases/assets/11')) {
      assert.equal(init.headers.Accept, 'application/octet-stream');
      return new Response(bytes, { status: 200 });
    }
    throw new Error('Unexpected request');
  } });
  const result = await client.getTable('immogr_communes');
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].name, 'Commune');
  assert.equal(result.metadata.classification, 'PUBLIC_REFERENCE');
  assert.equal(calls.length, 3);
});

test('restricted property rows require explicit access and asset hash mismatch fails closed', async () => {
  let assetCalls = 0;
  const client = createGitHubDatasetClient({ token: 'ghu_user', ownerGitHubId: '42', fetchImpl: async (url) => {
    if (String(url).includes('/contents/migration/source-postgres/latest.json')) return contents(latest);
    if (String(url).includes('/contents/migration/source-postgres/run-1-1.json')) return contents(manifest);
    if (String(url).includes('/releases/assets/13')) { assetCalls++; return new Response('tampered', { status: 200 }); }
    throw new Error('Unexpected request');
  } });
  await assert.rejects(() => client.getTable('immogr_properties'), /explicit includeRestricted grant/);
  assert.equal(assetCalls, 0);
  await assert.rejects(() => client.getTable('immogr_properties', { includeRestricted: true }), /integrity check failed/);
  assert.equal(assetCalls, 1);
});

test('rejects unsafe latest manifest paths', async () => {
  const client = createGitHubDatasetClient({ token: 'ghu_user', ownerGitHubId: '42', fetchImpl: async () => contents({ ...latest, manifestPath: 'migration/../secrets.json' }) });
  await assert.rejects(() => client.getManifest(), /pointer is invalid/);
});
