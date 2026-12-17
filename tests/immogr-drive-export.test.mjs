/**
 * Category: ImmoGR — export of the registry to the owner's Google Sheet and Doc (synthetic data, stubbed Google).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { exportToDrive, folderId, toTable } from '../scripts/immogr-drive-export.mjs';

const rows = [{ localityId: 'chur', displayName: '=HYPERLINK("x")', unitType: 'apartment', rooms: 2, address: 'Example 1', priceText: 'CHF 1', contacts: [{ name: 'Agency', value: '000', source: { url: 'https://example.invalid/a' } }] }];
const key = JSON.stringify({ client_email: 'sa@example.invalid', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('Drive export writes the existing Sheet and Doc without creating files', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', body: String(init.body || '') });
    if (String(url).includes('oauth2')) return reply({ access_token: 't' });
    if (String(url).includes('/drive/v3/files')) return reply({ files: [{ id: 's1', name: 'ImmoFinder listings', mimeType: 'application/vnd.google-apps.spreadsheet' }, { id: 'd1', name: 'ImmoGR drafts', mimeType: 'application/vnd.google-apps.document' }] });
    if (String(url).includes('fields=sheets')) return reply({ sheets: [{ properties: { sheetId: 0, title: 'Sheet1' } }] });
    if (String(url).includes('fields=body')) return reply({ body: { content: [{ endIndex: 10 }] } });
    return reply({});
  };
  const result = await exportToDrive({ rows, key, folder: 'https://drive.google.com/drive/folders/abcdefghij123', fetchImpl });
  assert.deepEqual(result, { records: 1, written: ['Sheet', 'Doc'] });
  assert.ok(calls.some((c) => c.method === 'PUT' && c.url.includes('valueInputOption=RAW')));
  assert.ok(!calls.some((c) => c.method === 'POST' && /drive\/v3\/files/.test(c.url)), 'no file is created');
});

test('Drive export explains a folder it cannot read and accepts an ID or a link', async () => {
  const fetchImpl = async (url) => String(url).includes('oauth2') ? reply({ access_token: 't' }) : reply({}, 404);
  await assert.rejects(exportToDrive({ rows, key, folder: 'abcdefghij123', fetchImpl }), /share the folder with the service account/);
  assert.equal(folderId('abcdefghij123'), 'abcdefghij123');
  assert.equal(toTable(rows)[1][8], 'https://example.invalid/a');
});
