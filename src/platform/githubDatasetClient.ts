const API = 'https://api.github.com';
const REPOSITORY = 'ecooorg/Mosaic-data';
export type MosaicDatasetTable = 'immogr_communes' | 'immogr_localities' | 'immogr_properties';
export type DatasetManifest = {
  schemaVersion: number;
  kind: 'mosaic.private.dataset.manifest';
  status: string;
  release: { tag: string; id: number; draft: boolean; private: boolean };
  tables: Record<MosaicDatasetTable, {
    rows: number; classification: string; key: string[]; assetId: number; sizeBytes: number; sha256: string;
  }>;
};
type Options = { token: string; ownerGitHubId: string | number; fetchImpl?: typeof fetch };

async function decodeContent(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error('Private dataset manifest is unavailable.');
  const body = await response.json() as { content?: string; encoding?: string; type?: string };
  if (body.type !== 'file' || body.encoding !== 'base64' || typeof body.content !== 'string') {
    throw new Error('Private dataset manifest response is invalid.');
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(body.content.replace(/\s/g, '')), (char) => char.charCodeAt(0))));
}

async function digest(bytes: ArrayBuffer): Promise<string> {
  const copy = bytes.slice(0);
  const value = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return 'sha256:' + Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createGitHubDatasetClient(options: Options) {
  const token = String(options.token || '').trim();
  const ownerGitHubId = String(options.ownerGitHubId || '');
  if (!token || !/^[1-9][0-9]{0,19}$/.test(ownerGitHubId)) throw new TypeError('A short-lived GitHub token and numeric owner ID are required.');
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + token,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  async function readJson(path: string): Promise<any> {
    const response = await fetchImpl(API + '/repos/' + REPOSITORY + '/contents/' + path + '?ref=main', { headers });
    return decodeContent(response);
  }

  async function getManifest(): Promise<DatasetManifest> {
    const latest = await readJson('migration/source-postgres/latest.json') as any;
    if (latest.kind !== 'mosaic.private.dataset.latest' || latest.status !== 'verified_private_bundle' ||
        typeof latest.manifestPath !== 'string' || !latest.manifestPath.startsWith('migration/source-postgres/run-') ||
        !latest.manifestPath.endsWith('.json') || latest.manifestPath.includes('..')) {
      throw new Error('Latest private dataset pointer is invalid.');
    }
    const manifest = await readJson(latest.manifestPath) as DatasetManifest;
    if (manifest.schemaVersion !== 1 || manifest.kind !== 'mosaic.private.dataset.manifest' ||
        manifest.status !== 'preserved_pending_runtime_import' || manifest.release?.draft !== true ||
        manifest.release?.private !== true || !manifest.tables) {
      throw new Error('Private dataset manifest failed validation.');
    }
    return manifest;
  }

  async function getTable(table: MosaicDatasetTable, opts: { includeRestricted?: boolean } = {}) {
    if (!['immogr_communes', 'immogr_localities', 'immogr_properties'].includes(table)) throw new TypeError('Unsupported dataset table.');
    const manifest = await getManifest();
    const metadata = manifest.tables[table];
    const expectedClassification = {
      immogr_communes: 'PUBLIC_REFERENCE',
      immogr_localities: 'INTERNAL_CONFIGURATION',
      immogr_properties: 'RESTRICTED_PERSONAL_DATA',
    }[table];
    const expectedKey = {
      immogr_communes: ['bfs_id'],
      immogr_localities: ['locality_id'],
      immogr_properties: ['locality_name', 'property_key'],
    }[table];
    if (!metadata || metadata.classification !== expectedClassification ||
        JSON.stringify(metadata.key) !== JSON.stringify(expectedKey) ||
        !Number.isSafeInteger(metadata.assetId) || metadata.assetId <= 0 ||
        !Number.isSafeInteger(metadata.sizeBytes) || metadata.sizeBytes < 0 ||
        !Number.isSafeInteger(metadata.rows) || metadata.rows < 0 || !/^sha256:[a-f0-9]{64}$/.test(metadata.sha256)) {
      throw new Error('Dataset table metadata is invalid.');
    }
    if (metadata.classification === 'RESTRICTED_PERSONAL_DATA' && opts.includeRestricted !== true) {
      throw new Error('Restricted personal data requires an explicit includeRestricted grant.');
    }
    const response = await fetchImpl(API + '/repos/' + REPOSITORY + '/releases/assets/' + metadata.assetId, {
      headers: { ...headers, Accept: 'application/octet-stream' },
    });
    if (!response.ok) throw new Error('Private dataset asset download failed.');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== metadata.sizeBytes || await digest(bytes) !== metadata.sha256) throw new Error('Private dataset asset integrity check failed.');
    const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const rows = content.trimEnd().split('\n').filter(Boolean).map((line) => JSON.parse(line));
    if (rows.length !== metadata.rows) throw new Error('Private dataset row-count check failed.');
    const key = (row: Record<string, unknown>) => table === 'immogr_properties'
      ? JSON.stringify([row.locality_name, row.property_key])
      : String(row[table === 'immogr_communes' ? 'bfs_id' : 'locality_id']);
    const keys = rows.map(key);
    if (keys.some((value) => !value || value === 'null') || new Set(keys).size !== keys.length) {
      throw new Error('Private dataset stable-key check failed.');
    }
    return Object.freeze({ rows, metadata: Object.freeze({ ...metadata }), manifest });
  }

  return Object.freeze({ getManifest, getTable });
}
