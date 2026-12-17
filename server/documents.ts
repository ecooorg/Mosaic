/**
 * Documents the agent can hand to the person as files (DOCX and PDF).
 *
 * The model never writes a file. It returns a small structured `document` (title + blocks) in plain text;
 * this module validates and cleans it, and builds the file on demand. Nothing is stored on the server.
 * PDF uses an embedded DejaVu Sans font so Cyrillic, Latin and Greek render correctly.
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { renderPdf } from './documentPdf.ts';
import type { DocumentSpec } from './documentSpec.ts';

export * from './documentSpec.ts';
export { buildDocx, columnShares } from './documentDocx.ts';

const require_ = createRequire(import.meta.url);
let fontDir: string | null = null;
function fonts() {
  if (!fontDir) fontDir = path.join(path.dirname(require_.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
  return {
    R: path.join(fontDir, 'DejaVuSans.ttf'),
    B: path.join(fontDir, 'DejaVuSans-Bold.ttf'),
    I: path.join(fontDir, 'DejaVuSans-Oblique.ttf'),
  };
}

export function buildPdf(spec: DocumentSpec): Promise<Buffer> {
  return renderPdf(spec, PDFDocument, fonts());
}
