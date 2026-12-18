import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { ingestArchive, ingestFiles, ingestZip } from '../src/workspace/ingest.ts';

test('ZIP ingest loads JSZip lazily and accepts a normal archive', async () => {
  const zip = new JSZip();
  zip.file('docs/readme.txt', 'Mosaic workspace');
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const result = await ingestZip(bytes);
  assert.equal(result.report.accepted, 1);
  assert.equal(result.entries[0]?.path, 'docs/readme.txt');
});

test('archive dispatch and folder ingest load JSZip lazily', async () => {
  const zip = new JSZip();
  zip.file('notes.txt', 'hello');
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const archiveResult = await ingestArchive(bytes);
  assert.equal(archiveResult.report.accepted, 1);

  const folderResult = await ingestFiles([{
    name: 'folder-note.txt',
    arrayBuffer: async () => new TextEncoder().encode('folder content').buffer,
  }]);
  assert.equal(folderResult.report.accepted, 1);
  assert.equal(folderResult.entries[0]?.path, 'folder-note.txt');
});
