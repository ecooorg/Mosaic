import { createHash } from 'node:crypto';
import { ARCHIVE_LOCALITY_IDS, inferLocalityFromText } from './archive-locality-config.ts';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export type ManualUploadDocument = {
  documentId: string;
  localityId: string;
  sourceId: string;
  title: string;
  url: string;
  publisher: string;
  sourceFamily: string;
  retrievedAt: string;
  contentType: 'application/pdf';
  pageCount?: number;
  extractedText: string;
  sha256: string;
  accessStatus: 'owner_supplied_local_file';
  rightsStatus: 'owner_supplied_rights_not_independently_assessed';
  manualUpload: true;
  publishedAt?: string;
};

const ROOT = path.resolve(process.cwd(), 'data/immogr/archive/manual_uploads');
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 1_500_000;
const MAX_FILES_PER_LOCALITY = 100;
const CACHE = new Map<string, { mtimeMs: number; size: number; document: ManualUploadDocument }>();

export function localityForFilename(name: string): string | null {
  // In this owner-supplied folder, an explicit filename prefix is an intentional locality assignment.
  if (/^says(?:[_\s-]|$)/i.test(String(name || ''))) return 'says';
  return inferLocalityFromText(name);
}

async function extractPdf(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const result = await extractText(pdf, { mergePages: false });
  const pageTexts = (Array.isArray(result.text) ? result.text : [String(result.text ?? '')])
    .map(value => String(value).replace(/[ \t]+\n/g, '\n').trim());
  return { text: pageTexts.join('\n\n').slice(0, MAX_EXTRACTED_CHARS), pages: Number(result.totalPages) || pageTexts.length };
}

async function loadOne(localityId: string, filename: string): Promise<ManualUploadDocument | null> {
  const fullPath = path.join(ROOT, filename);
  const info = await stat(fullPath);
  if (!info.isFile() || info.size < 100 || info.size > MAX_FILE_BYTES || !/\.pdf$/i.test(filename)) return null;
  const key = fullPath;
  const cached = CACHE.get(key);
  if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) return cached.document;

  const bytes = await readFile(fullPath);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const { text, pages } = await extractPdf(bytes);
  const stem = path.basename(filename, path.extname(filename));
  const namedYear=stem.match(/(?:^|[^0-9])(20[0-2][0-9])(?:[^0-9]|$)/)?.[1];
  const reportYear=stem.match(/JB(0[6-9]|1[0-9]|2[0-6])/i)?.[1];
  const publicationYear=namedYear?Number(namedYear):reportYear?2000+Number(reportYear):null;
  const documentId = `manual-${sha256.slice(0, 16)}`;
  const document: ManualUploadDocument = {
    documentId,
    localityId,
    sourceId: `manual-upload-${sha256.slice(0, 16)}`,
    title: stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(),
    url: `https://github.com/ecooorg/Mosaic-data/blob/main/data/immogr/archive/manual_uploads/${encodeURIComponent(filename)}`,
    publisher: 'Owner-supplied manual archive upload',
    sourceFamily: 'owner_supplied_public_exports',
    retrievedAt: new Date(info.mtimeMs).toISOString(),
    contentType: 'application/pdf',
    pageCount: pages,
    extractedText: text,
    sha256,
    accessStatus: 'owner_supplied_local_file',
    rightsStatus: 'owner_supplied_rights_not_independently_assessed',
    manualUpload: true,
    ...(publicationYear?{publishedAt:`${publicationYear}-01-01`}: {})
  };
  CACHE.set(key, { mtimeMs: info.mtimeMs, size: info.size, document });
  return document;
}

export async function readManualUploadDocuments(localityId: string): Promise<ManualUploadDocument[]> {
  if (!ARCHIVE_LOCALITY_IDS.includes(localityId)) throw new Error('UNKNOWN_LOCALITY');
  let filenames: string[];
  try { filenames = (await readdir(ROOT)).sort((a, b) => a.localeCompare(b, 'de-CH')); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const selected = filenames.filter(name => localityForFilename(name) === localityId && /\.pdf$/i.test(name)).slice(0, MAX_FILES_PER_LOCALITY);
  const documents: ManualUploadDocument[] = [];
  for (const filename of selected) {
    try {
      const document = await loadOne(localityId, filename);
      if (document) documents.push(document);
    } catch (error) {
      // A corrupt, encrypted, oversized or unsupported PDF must not break the
      // entire locality search; it remains visible as a failed manual upload.
      const message = String((error as Error)?.message || error).slice(0, 180);
      console.warn('[ImmoGR] manual PDF extraction skipped', { localityId, filename, reason: message });
    }
  }
  return documents;
}
