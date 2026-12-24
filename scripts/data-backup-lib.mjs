// Shared helpers for the GitHub backup of everything Cloudflare holds (D1 rows and R2 objects) and for restoring it.
import { createHash } from 'node:crypto';

export const D1_DEFAULT_ID = '0e863f76-7fc4-4a94-952b-9e133d583c07';
export const R2_DEFAULT_BUCKET = 'mosaic-staging-objects';
// Session rows hold hashed login tokens: they are never copied into the repository.
export const EXCLUDED_TABLES = new Set(['sessions']);

// For repeatable requests only (reads, overwrites, deletes): one dropped connection must not fail a run of a thousand calls.
export async function fetchWithRetry(url, init = {}, { attempts = 5, delayMs = 1000, fetchImpl = fetch } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetchImpl(url, init);
      if ((response.status !== 429 && response.status < 500) || attempt >= attempts) return response;
    } catch (error) {
      if (attempt >= attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
  }
}

export function cloudflareClient({ token, account }) {
  if (!token || !account) throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required');
  const base = 'https://api.cloudflare.com/client/v4/accounts/' + account;
  const headers = { authorization: 'Bearer ' + token };
  async function json(path, init = {}, send = fetch) {
    const response = await send(base + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.success === false) throw new Error(path.split('?')[0] + ' failed: HTTP ' + response.status + ' ' + JSON.stringify(body.errors || []).slice(0, 200));
    return body;
  }
  return {
    base, headers, json,
    async d1(databaseId, sql, params = []) {
      const body = await json('/d1/database/' + databaseId + '/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sql, params }) }, fetchWithRetry);
      return body.result?.[0]?.results || [];
    },
    async listObjects(bucket) {
      const items = []; let cursor = '';
      for (;;) {
        const body = await json('/r2/buckets/' + bucket + '/objects?per_page=1000' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), {}, fetchWithRetry);
        items.push(...(body.result || []));
        cursor = body.result_info?.cursor || '';
        if (!cursor || !(body.result || []).length) break;
      }
      return items;
    },
    async getObject(bucket, key) {
      const response = await fetchWithRetry(base + '/r2/buckets/' + bucket + '/objects/' + encodeURIComponent(key), { headers });
      if (!response.ok) throw new Error('R2 GET failed: HTTP ' + response.status + ' ' + key);
      return Buffer.from(await response.arrayBuffer());
    },
    async deleteObject(bucket, key) {
      const response = await fetchWithRetry(base + '/r2/buckets/' + bucket + '/objects/' + encodeURIComponent(key), { method: 'DELETE', headers });
      // 404: an earlier attempt already removed the object.
      if (!response.ok && response.status !== 404) throw new Error('R2 DELETE failed: HTTP ' + response.status + ' ' + key);
    },
    async putObject(bucket, key, bytes) {
      const response = await fetchWithRetry(base + '/r2/buckets/' + bucket + '/objects/' + encodeURIComponent(key), { method: 'PUT', headers: { ...headers, 'content-type': 'application/octet-stream' }, body: bytes });
      if (!response.ok) throw new Error('R2 PUT failed: HTTP ' + response.status + ' ' + key);
    },
  };
}

export function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return "'" + String(value).replace(/'/g, "''") + "'";
}
export function insertStatement(table, row) {
  const columns = Object.keys(row);
  return 'INSERT OR REPLACE INTO "' + table + '"(' + columns.map((c) => '"' + c + '"').join(',') + ') VALUES(' + columns.map((c) => sqlLiteral(row[c])).join(',') + ')';
}
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const safeKeyPath = (key) => key.split('/').map((part) => part.replace(/[^A-Za-z0-9._ -]/g, '_')).join('/');
