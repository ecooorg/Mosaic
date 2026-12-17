import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function readJsonl(url) {
  try {
    const text = await readFile(url, 'utf8');
    return text.trim() ? text.trim().split(/\r?\n/).map(line => JSON.parse(line)) : [];
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

test('ImmoGR button searches only the canonical residential registry', async () => {
  const ui = await readFile(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  const routes = await readFile(new URL('../server/immogr/index.ts', import.meta.url), 'utf8');
  const archive = await readFile(new URL('../server/immogr/locality-archive.ts', import.meta.url), 'utf8');
  const server = await readFile(new URL('../server.ts', import.meta.url), 'utf8');
  const index = JSON.parse(await readFile(new URL('../data/immogr/archive/locality-index.json', import.meta.url), 'utf8'));
  const activeTargets = index.targets.filter(target => target.archiveState === 'collecting');
  assert.ok(activeTargets.length >= 4);
  const archives = await Promise.all(activeTargets.map(async target => {
    const base = '../data/immogr/archive/' + target.id + '/';
    const manifest = JSON.parse(await readFile(new URL(base + 'manifest.json', import.meta.url), 'utf8'));
    const properties = await readJsonl(new URL(base + 'properties.jsonl', import.meta.url));
    const documents = await readJsonl(new URL(base + 'documents.jsonl', import.meta.url));
    return { target, manifest, properties, documents };
  }));
  const canonicalProperties = await readJsonl(new URL('../data/immogr/registry/properties.jsonl', import.meta.url));
  const allProperties = canonicalProperties.filter(property => activeTargets.some(target => target.id === property.localityId));
  const allDocuments = archives.flatMap(row => row.documents);

  assert.ok(ui.includes("fetch('/api/immogr/search-all?offset='"));
  assert.ok(ui.includes('immogr-filter-settings'));
  assert.ok(ui.includes('Settings'));
  assert.ok(ui.includes('Local search'));
  assert.ok(ui.includes('External search'));
  assert.ok(ui.includes('/api/immogr/external-search'));
  assert.ok(ui.includes('immogr-candidate-cards'));
  for (const label of ['Address:', 'Number of rooms:', 'Price:', 'Description:', 'Additional details', 'Sources:']) assert.ok(ui.includes(label));
  assert.ok(ui.includes('#0000ee'));
  assert.ok(!ui.includes('#cc0000'));
  assert.ok(ui.includes('model.address'));
  assert.ok(ui.includes('model.contacts'));
  assert.ok(ui.includes('card.supportingDocuments?.length'));
  assert.ok(!ui.includes('immogr-archive-status') && !ui.includes('immogr-archive-coverage') && !ui.includes('immogr-archive-documents'));
  assert.ok(!ui.includes('source-first-benchmark') && !ui.includes('source-first-diagnostics'));
  assert.ok(ui.includes('immogr-saved-cards-loading'), 'the locality archive loading state remains visible');
  assert.ok(routes.includes('searchLocalityArchive(localityId, query)'));
  assert.ok(routes.includes('externalSearchProvidersInvoked: false'));
  assert.ok(routes.includes('RETIRED_EXTERNAL_DISCOVERY'));
  assert.ok(!routes.includes('buildProviderDiscoveryQueries') && !routes.includes('collectProviderDiscoverySources') && !routes.includes('dependencies.search') && !routes.includes('crawlRegisteredSources'));
  assert.ok(archive.includes('data/immogr/registry/properties.jsonl'));
  assert.ok(archive.includes('data/immogr/registry/properties.jsonl'));
  assert.ok(archive.includes('CANONICAL_REGISTRY_MISSING'));
  assert.ok(!archive.includes('stagedText'));
  assert.ok(!archive.includes('legacyCardsToResidentialProperties'));
  assert.ok(!routes.includes('mergeSavedImmoGRCardsIntoArchiveResults'));
  assert.ok(!routes.includes('readSavedImmoGRCardsFromGitHub'));
  assert.ok(archive.includes('properties.jsonl'));
  assert.ok(archive.includes('sourceFamiliesUnresolved'));
  assert.ok(archive.includes('documentMatches'));
  assert.ok(archive.includes('documentText(localityId, document)'));
  assert.ok(server.includes('registerImmoGRRoutes(app, { appAuthEnabled: APP_AUTH_ENABLED, authenticated })'));
  assert.ok(!server.includes('runImmoGRProviderSearch'));

  assert.ok(archives.every(({ target, manifest, properties, documents }) =>
    manifest.localityId === target.id &&
    typeof manifest.completeness.complete === 'boolean' &&
    manifest.totals.propertyRecords === properties.length &&
    manifest.totals.documents === documents.length
  ));
  assert.ok(archives.some(row => row.manifest.sourceFamilies.some(f => f.status === 'partially_collected' || f.status === 'sources_discovered')));
  assert.ok(allProperties.length > 0);
  assert.ok(allProperties.some(p => p.status === 'cross_checked_historical_current'));
  assert.ok(allProperties.some(p => p.status === 'needs_review'));
  assert.ok(allProperties.every(p => activeTargets.some(target => target.id === p.localityId) && ['apartment','house','chalet'].includes(p.unitType) && p.evidence?.length && p.evidence[0].sourceId));
  assert.ok(allDocuments.some(d => d.title?.includes('Unterkunftsbroschüre') && d.extractedText?.includes('SOURCE:')));
  assert.ok(archives.reduce((sum, row) => sum + row.manifest.totals.sources, 0) >= 18);
  assert.ok(allDocuments.length >= 18);
  assert.ok(archives.reduce((sum, row) => sum + row.manifest.totals.entries, 0) >= 31);
});
