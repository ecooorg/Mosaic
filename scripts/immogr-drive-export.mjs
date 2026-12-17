/**
 * Writes the ImmoGR registry into the owner's Google Drive folder: one Google Sheet and one Google Doc that
 * the owner created there (a service account cannot create files in a personal Drive). Only counts and
 * status codes are printed, because workflow logs are public and the records contain contact data.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SHEET_NAMES = ['ImmoGR listings', 'ImmoFinder listings'];
export const DOC_NAMES = ['ImmoGR drafts', 'ImmoFinder drafts'];
export const HEADER = ['Locality', 'Title', 'Type', 'Rooms', 'Area m²', 'Price', 'Address', 'Contacts', 'Source', 'Review status'];
const SCOPES = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/documents';
const SETUP = `Create a Google Sheet "${SHEET_NAMES[0]}" and a Google Doc "${DOC_NAMES[0]}" in the folder, share the folder with the service account (client_email in the key) as Editor, and enable the Drive, Sheets and Docs APIs.`;

export const folderId = (value) => String(value || '').trim().match(/(?:folders\/|^)([A-Za-z0-9_-]{10,})/)?.[1] || '';
const cell = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000);
const link = (row) => (row.contacts || []).map((c) => c?.source?.url).concat((row.evidence || []).map((e) => e?.url || e?.sourceUrl)).find((url) => /^https?:\/\//.test(url || '')) || '';

export function toTable(rows) {
  return [HEADER, ...[...rows]
    .sort((a, b) => String(a.localityId).localeCompare(String(b.localityId)) || String(a.address).localeCompare(String(b.address)))
    .map((r) => [r.localityId, r.displayName, r.unitType, r.rooms ?? '', r.areaSqm ?? '', r.priceText, r.address,
      (r.contacts || []).map((c) => [c.name, c.value].filter(Boolean).join(': ')).join('; '), link(r), r.reviewStatus].map(cell))];
}

export function toText(table) {
  const [, ...rows] = table;
  return `ImmoGR listings (${rows.length})\n\n` + rows.map((r) => [r[1] || r[6], [r[2], r[3] && `${r[3]} rooms`, r[4] && `${r[4]} m²`, r[5]].filter(Boolean).join(' · '), r[6], r[7], r[8]].filter(Boolean).join('\n')).join('\n\n') + '\n';
}

async function accessToken(account, fetchImpl) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: account.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 })}`;
  const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(account.private_key).toString('base64url')}`;
  const response = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const data = await response.json().catch(() => ({}));
  if (!data.access_token) throw new Error(`Google refused the service-account key (HTTP ${response.status}).`);
  return data.access_token;
}

export async function exportToDrive({ rows, key, folder, fetchImpl = fetch }) {
  const headers = { Authorization: `Bearer ${await accessToken(JSON.parse(key), fetchImpl)}`, 'Content-Type': 'application/json' };
  const api = async (step, url, init = {}) => {
    const response = await fetchImpl(url, { ...init, headers });
    if (!response.ok) throw new Error(`${step} failed (HTTP ${response.status}). ${SETUP}`);
    return response.json();
  };
  const id = folderId(folder);
  const query = encodeURIComponent(`'${id}' in parents and trashed=false`);
  const { files = [] } = await api('Reading the folder', `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  const find = (names, type) => names.map((name) => files.find((f) => f.name === name && f.mimeType === `application/vnd.google-apps.${type}`)).find(Boolean)?.id;
  const sheet = find(SHEET_NAMES, 'spreadsheet');
  const doc = find(DOC_NAMES, 'document');
  if (!sheet && !doc) throw new Error(`Neither file is visible in the folder. ${SETUP}`);
  const table = toTable(rows);
  const written = [];
  if (sheet) {
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${sheet}`;
    const { sheets } = await api('Reading the Sheet', `${base}?fields=sheets.properties(sheetId,title)`);
    const { sheetId, title } = sheets[0].properties;
    await api('Preparing the Sheet', `${base}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [
      { unmergeCells: { range: { sheetId } } },
      { updateCells: { range: { sheetId }, fields: '*' } },
      { updateSheetProperties: { properties: { sheetId, gridProperties: { rowCount: table.length + 1, columnCount: HEADER.length, frozenRowCount: 1, hideGridlines: false } }, fields: 'gridProperties(rowCount,columnCount,frozenRowCount,hideGridlines)' } },
      { repeatCell: { range: { sheetId, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
    ] }) });
    // RAW keeps text from web sources from being read as formulas.
    await api('Writing the Sheet', `${base}/values/${encodeURIComponent(`'${title.replace(/'/g, "''")}'!A1`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: table }) });
    written.push('Sheet');
  }
  if (doc) {
    const base = `https://docs.googleapis.com/v1/documents/${doc}`;
    const current = await api('Reading the Doc', `${base}?fields=body.content.endIndex`);
    const end = Number(current.body?.content?.at(-1)?.endIndex || 1);
    const text = toText(table);
    const range = { startIndex: 1, endIndex: 1 + text.length };
    await api('Writing the Doc', `${base}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [
      ...(end > 2 ? [{ deleteContentRange: { range: { startIndex: 1, endIndex: end - 1 } } }] : []),
      { insertText: { location: { index: 1 }, text } },
      { updateTextStyle: { range, textStyle: {}, fields: '*' } },
      { updateParagraphStyle: { range, paragraphStyle: { namedStyleType: 'NORMAL_TEXT' }, fields: 'namedStyleType,shading,borderTop,borderBottom,borderLeft,borderRight' } },
      { updateDocumentStyle: { documentStyle: { background: {} }, fields: 'background' } },
    ] }) });
    written.push('Doc');
  }
  return { records: table.length - 1, written };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const required = ['GOOGLE_SERVICE_ACCOUNT_JSON', 'IMMOGR_DRIVE_FOLDER_ID'];
  for (const name of required) console.log(`${name}: ${process.env[name] ? 'set' : 'MISSING'}`);
  if (required.some((name) => !process.env[name])) {
    console.log('::warning::Google Drive export is not configured; nothing was written.');
  } else {
    try {
      const rows = readFileSync(process.argv[2] || 'data/immogr/registry/properties.jsonl', 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);
      const result = await exportToDrive({ rows, key: process.env.GOOGLE_SERVICE_ACCOUNT_JSON, folder: process.env.IMMOGR_DRIVE_FOLDER_ID });
      console.log(`Exported ${result.records} records to: ${result.written.join(' and ')}.`);
    } catch (error) {
      // Parser errors can quote the key or a record, so only this script's own messages are printed.
      console.log(`::error::${error instanceof SyntaxError ? 'The key or the registry is not valid JSON.' : error.message}`);
      process.exitCode = 1;
    }
  }
}
