import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extractSchemaFactsFromJsonLd, normalizeLocalityLabel } from '../src/immogr/local-schema.ts';
import { extractImmoGRDetailLinks, isImmoGRCatalogPageUrl } from '../server/immogr/deterministic-extractor.ts';
import { normalizeImmoGRListingAnalysis } from '../server/immogr/listing-analysis.ts';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('ImmoGR persistence is additive and isolated from retired ImmoFinder', () => {
  const sql = read('migrations/031_immogr_core.sql').toLowerCase();
  for (const table of ['immogr_sources','immogr_runs','immogr_source_pages','immogr_listings','immogr_owners','immogr_contacts','immogr_evidence','immogr_events','immogr_reviews']) {
    assert.match(sql, new RegExp('create table if not exists ' + table));
  }
  assert.doesNotMatch(sql, /immofinder_/);
  assert.doesNotMatch(sql, /drop table|truncate table|alter table immofinder/i);
});

test('source schema migration stores technical retrieval outcomes', () => {
  const migration = read('migrations/037_immogr_source_technical_metadata.sql').toLowerCase();
  assert.match(migration, /drop column if exists terms_url/);
  assert.match(migration, /drop column if exists robots_reviewed_at/);
  assert.match(migration, /rename column access_decision to retrieval_status/);
  assert.match(migration, /source_acquisition/);
});

test('manual research failures are stored as technical outcomes', () => {
  const migration = read('migrations/038_immogr_manual_research_outcome.sql').toLowerCase();
  assert.match(migration, /request_failed/);
});

test('ImmoGR exposes saved search results, run history and measured source yield', () => {
  const routes = read('server/immogr/index.ts');
  const ui = read('src/ImmoGR.tsx');
  assert.match(routes, /\/api\/immogr\/listings/);
  assert.match(routes, /\/api\/immogr\/runs/);
  assert.match(routes, /\/api\/immogr\/source-scorecard/);
  assert.match(routes, /pipeline_exception/);
  assert.match(routes, /count\(DISTINCT e\.listing_id\)/);
  assert.match(routes, /for \(const source of sourceRegistry\.sources\)/);
  assert.match(ui, /Source performance/);
  assert.match(ui, /Recent search runs/);
  assert.ok(ui.includes("fetch('/api/immogr/listings?limit=100'"));
});

test('ImmoGR listings support rooms as a normalized property type', () => {
  const migration = read('migrations/039_immogr_room_property_type.sql').toLowerCase();
  assert.match(migration, /'room'/);
  assert.match(migration, /immogr_listings_property_type_check/);
});

test('ImmoGR admission data model enforces evidence and explicit unknown owner state', () => {
  const sql = read('migrations/031_immogr_core.sql').toLowerCase();
  assert.match(sql, /owner_class.*unknown/);
  assert.match(sql, /quote text not null/);
  assert.match(sql, /source_url text not null/);
  assert.match(sql, /page_block text not null/);
  assert.match(sql, /extraction_method text not null/);
  assert.match(sql, /price_period.*month.*week.*night.*season.*unknown/);
  assert.match(sql, /canonical_url text not null unique/);
});

test('active migration runner applies the complete current migration directory', () => {
  const runner = read('scripts/migrate.mjs');
  assert.match(runner, /const files = allFiles;/);
  assert.doesNotMatch(runner, /isRetiredImmoFinderMigration|immofinder/i);
  const migrations = readdirSync(new URL('../migrations/', import.meta.url));
  assert.equal(migrations.some((name) => /immofinder/i.test(name)), false);
  assert.equal(migrations.some((name) => /^0(2[0-9]|30)_/.test(name)), false);
});

test('owner-defined ImmoGR locality catalogue contains two groups of 22 plus standalone Chur', async () => {
  const { IMMOGR_LOCALITIES, localitiesForMode } = await import('../server/immogr/localities.ts');
  const csv = read('config/immogr/localities.csv');
  assert.equal(IMMOGR_LOCALITIES.length, 45);
  assert.equal(IMMOGR_LOCALITIES.filter((item) => item.group === 0).length, 1);
  assert.equal(localitiesForMode('chur').length, 1);
  assert.equal(localitiesForMode('chur')[0].name, 'Chur');
  assert.equal(new Set(IMMOGR_LOCALITIES.map((item) => item.id)).size, 45);
  assert.equal(IMMOGR_LOCALITIES.filter((item) => item.group === 1).length, 22);
  assert.equal(IMMOGR_LOCALITIES.filter((item) => item.group === 2).length, 22);
  assert.equal(localitiesForMode('group1').length, 22);
  assert.equal(localitiesForMode('group2').length, 22);
  assert.equal(localitiesForMode('both').length, 44);
  assert.equal(localitiesForMode('chur')[0].id, 'chur');
  assert.match(csv, /id,locality,canton,group/);
  assert.match(csv, /araschgen,"Araschgen",GR,1/);
  assert.match(csv, /valbella,"Valbella",GR,2/);
  assert.match(csv, /chur,\"Chur\",GR,0/);
});

test('ImmoGR exposes locality groups and UI submits locality-scoped discovery', () => {
  const routes = read('server/immogr/index.ts');
  const ui = read('src/ImmoGR.tsx');
  assert.match(routes, /\/api\/immogr\/localities/);
  assert.match(routes, /localitiesForMode/);
  assert.match(routes, /req\.body\?\.localityIds/);
  assert.match(routes, /selectedLocalities/);
  assert.match(routes, /localityNames: selectedLocalities\.map/);
  assert.match(routes, /maxQueries: Math\.min\(45, searchableSources\.length\)/);
  assert.match(routes, /const searchableSources = sourceScope\.sources\.filter/);
  assert.match(routes, /const directPollSources = searchableSources\.map/);
  assert.match(routes, /fetchImmoGRPage\(requestedUrl/);
  assert.match(routes, /direct_source_poll/);
  assert.match(routes, /Foreground methods are additive/);
  assert.ok(routes.indexOf('const directPollStartedAt') >= 0);
  assert.ok(routes.indexOf('const directPollStartedAt') < routes.indexOf('const pollOneSource'));
  assert.match(routes, /const searchDeadlineAt = directPollStartedAt \+ IMMOGR_SEARCH_TOTAL_BUDGET_MS/);
  assert.match(routes, /status:'discovery_empty'/);
  assert.match(routes, /const recheckSources = selectedSources/);
  assert.doesNotMatch(routes, /source\.searchMode/);
  assert.match(routes, /maxSources: 500/);
  assert.match(routes, /fetchPages: false/);
  assert.match(routes, /isDiscoveryUrlInScope\(source\.url, searchableSources\)/);
  assert.match(routes, /acceptedCandidates\.slice\(0, 500\)/);
  assert.match(ui, /fetch\('\/api\/immogr\/localities\?groupMode=/);
  assert.match(ui, /localityIds: localityExpansion\.localityIds/); 
  assert.match(ui, /selectedLocalityIds, fallbackLocalityIds: localityExpansion\.fallbackLocalityIds/);
  assert.match(ui, /immogr\.searchLocalityIds\.test\.v2/);
  assert.match(ui, /const discoveryDiagnostics =/);
  assert.match(ui, /completed_without_leads/);
  assert.match(ui, /immogr-locality-grid/);
  assert.equal((ui.match(/<details className="immogr-more-filters">/g) || []).length, 1);
  assert.match(ui, /<summary>More search settings/);
  assert.match(ui, /<h3>Search area<\/h3>/);
  assert.match(ui, /<h3>Listing sources<\/h3>/);
  assert.match(ui, /All 45 localities/);
  assert.match(ui, /All sources/);
  assert.doesNotMatch(ui, /<details className="immogr-more-filters" open>/);
  assert.match(ui, /Download logs/);
  assert.match(ui, /Search/);
  assert.match(ui, /<summary>Research tools and source management<\/summary>/);
  assert.match(ui, /maxPages: 5000/);
  assert.match(ui, /fetch\('\/api\/immogr\/search'/);
});

test('locality database migration is additive and seeds exact owner scope', async () => {
  const { IMMOGR_LOCALITIES } = await import('../server/immogr/localities.ts');
  const sql = read('migrations/033_immogr_localities.sql');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS immogr_localities/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS locality_id text REFERENCES immogr_localities/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS immogr_listings_locality_category_idx/);
  assert.equal((sql.match(/\('[-a-z0-9]+', '[^']+', 'GR', [12]\)/g) || []).length, 44);
  for (const locality of IMMOGR_LOCALITIES.filter((item) => item.group === 1 || item.group === 2)) assert.ok(sql.includes(`('${locality.id}', '${locality.name}', 'GR', ${locality.group})`));
  const churMigration = read('migrations/035_immogr_chur_locality.sql');
  assert.match(churMigration, /'chur', 'Chur', 'GR', 0/);
  assert.match(churMigration, /target_group IN \(0, 1, 2\)/);
  assert.doesNotMatch(sql + churMigration, /DROP TABLE|TRUNCATE/i);
});



test('ImmoGR personal notebook exposes all sources and validates owner-submitted manual observations', () => {
  const routes = read('server/immogr/index.ts');
  const ui = read('src/ImmoGR.tsx');
  const registry = JSON.parse(read('config/immogr/sources.json'));
  const migration = read('migrations/034_immogr_manual_reviews.sql');
  assert.match(routes, /\/api\/immogr\/sources/);
  assert.match(routes, /\/api\/immogr\/manual-reviews/);
  assert.match(routes, /stage: 'WP3_SEARCH_PIPELINE'/);
  assert.match(routes, /validOwnerClasses/);
  assert.match(routes, /validPropertyTypes/);
  assert.match(routes, /Personal ImmoGR notebook requires application authentication/);
  assert.match(routes, /localitiesForMode|IMMOGR_LOCALITIES/);
  assert.match(ui, /immogr-manual-research/);
  assert.match(ui, /Promise\.all\(\['both', 'chur'\]/);
  assert.match(ui, /Open original page/);
  assert.match(ui, /Save personal research note/);
  assert.match(ui, /Saved research cards/);
  assert.match(ui, /importLocalPageFile/);
  assert.match(ui, /extractFileContent/);
  assert.match(ui, /Open source website/);
  assert.match(ui, /Image OCR is not available yet/);
  assert.match(ui, /new DOMParser\(\)/);
  assert.match(ui, /file itself was not uploaded|original file was not uploaded/);
  assert.equal(registry.sources.length, 40);
  assert.ok(registry.sources.every((source) => source.manualReview?.personalNotebookCaptureStatus === 'enabled'));
  assert.equal(registry.sources.filter((source) => source.homepageUrl).length, 40);
  assert.ok(registry.sources.every((source) => source.homepageUrl && new URL(source.homepageUrl).protocol === 'https:'));
  assert.match(migration, /CREATE TABLE IF NOT EXISTS immogr_manual_reviews/);
  assert.match(migration, /REFERENCES immogr_localities/);
  assert.doesNotMatch(migration, /immofinder_|DROP TABLE|TRUNCATE/i);
});

test('ImmoGR local HTML JSON-LD extraction suggests facts without asserting verification', () => {
  const facts = extractSchemaFactsFromJsonLd([JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Apartment',
    name: 'Bright apartment in Felsberg',
    address: { '@type': 'PostalAddress', addressLocality: 'Felsberg' },
    offers: {
      '@type': 'Offer',
      price: "1'650",
      priceCurrency: 'CHF',
      priceSpecification: { unitText: 'month' },
      availabilityStarts: '2026-12-01'
    }
  })]);
  assert.equal(facts.pageTitle, 'Bright apartment in Felsberg');
  assert.equal(facts.propertyType, 'apartment');
  assert.equal(facts.priceAmount, '1650');
  assert.equal(facts.currency, 'CHF');
  assert.equal(facts.pricePeriod, 'month');
  assert.equal(facts.localityName, 'Felsberg');
  assert.equal(facts.availability, '2026-12-01');
  assert.deepEqual(extractSchemaFactsFromJsonLd(['not json']), {});
});


test('local JSON-LD handles localized rental periods and schema availability', () => {
  const facts = extractSchemaFactsFromJsonLd([JSON.stringify({
    '@graph': [{
      '@type': ['Apartment', 'Product'],
      name: 'Wohnung in St. Moritz',
      address: { '@type': 'PostalAddress', addressLocality: 'St. Moritz' },
      offers: {
        '@type': 'Offer',
        price: '1.850,00',
        priceCurrency: 'CHF',
        priceSpecification: { unitText: 'pro Monat' },
        availability: 'https://schema.org/InStock'
      }
    }]
  })]);
  assert.equal(facts.priceAmount, '1850');
  assert.equal(facts.pricePeriod, 'month');
  assert.equal(facts.availability, 'https://schema.org/InStock');
  assert.equal(facts.localityName, 'St. Moritz');
});

test('locality label normalization removes formatting differences but does not infer aliases', () => {
  assert.equal(normalizeLocalityLabel('  ST.  MORITZ '), normalizeLocalityLabel('St Moritz'));
  assert.equal(normalizeLocalityLabel('Müstair'), 'mustair');
  assert.notEqual(normalizeLocalityLabel('Sankt Moritz'), normalizeLocalityLabel('St. Moritz'));
  const week = extractSchemaFactsFromJsonLd([JSON.stringify({
    '@type': 'Apartment',
    offers: { price: 400, priceCurrency: 'CHF', priceSpecification: { unitText: 'Woche' } }
  })]);
  const night = extractSchemaFactsFromJsonLd([JSON.stringify({
    '@type': 'Apartment',
    offers: { price: 120, priceCurrency: 'CHF', priceSpecification: { unitText: 'Nuit' } }
  })]);
  assert.equal(week.pricePeriod, 'week');
  assert.equal(night.pricePeriod, 'night');
});


test('ImmoGR tablet page viewer keeps photo loading opt-in and source selection local', () => {
  const ui = read('src/ImmoGR.tsx');
  assert.match(ui, /data-testid="immogr-page-inspector"/);
  assert.match(ui, /Load photo previews/);
  assert.match(ui, /Download local probe plan/);
  assert.match(ui, /Research tools and source management/);
  assert.match(ui, /downloadSelectedProbeBatch/);
  assert.match(ui, /sourceSettingsMessage/);
  assert.match(ui, /immogr-probe-batch-results/);
  assert.match(ui, /Local research probe results/);
  assert.match(ui, /downloadLocalProbePlan/);
  assert.match(ui, /probeSecondUrl/);
  assert.match(ui, /immogr-photo-grid/);
  assert.match(ui, /min-height: 48px/);
  assert.match(ui, /@media \(max-width: 760px\)/);
  assert.match(ui, /immogr\.searchSourceIds\.test\.v2/);
  assert.match(ui, /sourceIds: selectedSourceIds/);
  assert.doesNotMatch(ui, /aria-pressed=\{selectedSourceId === source\.id\}/);
});


test('ImmoGR discovery is bounded to 500 candidate URLs and retains selected-domain boundaries', () => {
  const routes = read('server/immogr/index.ts');
  const search = read('server/webSearch.ts');
  assert.match(routes, /maxQueries: Math\.min\(45, searchableSources\.length\)/);
  assert.match(routes, /maxSources: 500/);
  assert.match(routes, /acceptedCandidates\.slice\(0, 500\)/);
  assert.match(routes, /outsideSelectedHostCount/);
  assert.match(routes, /isDiscoveryUrlInScope\(source\.url, searchableSources\)/);
  assert.match(routes, /discovery_candidate_journal/);
  assert.match(routes, /rejectedOutsideSelectedHostCount/);
  assert.match(routes, /site:' \+ source\.host/);
  assert.doesNotMatch(routes, /TESTING MODE: find ANY publicly indexed page/);
  assert.match(routes, /Discover individual accommodation objects/);
  assert.doesNotMatch(routes, /req\.body\?\.category === 'both'/);
  assert.match(routes, /const category = 'direct_rental' as const/);
  assert.match(routes, /freshLinksFound/);
  assert.match(routes, /historicalRowsLoaded/);
  assert.match(search, /maxQueries\?: number/);
  assert.match(search, /maxSources\?: number/);
  assert.match(search, /sources\.length >= maxSources/);
  assert.doesNotMatch(search, /sources\.length >= MAX_SOURCES\) continue/);
  assert.match(search, /Math\.min\(45, opts\.maxQueries/);
});


test('ImmoGR discovery and local research render separate, category-aware candidate cards', () => {
  const ui = read('src/ImmoGR.tsx');
  const routes = read('server/immogr/index.ts');
  const migration = read('migrations/036_immogr_research_category.sql');
  assert.doesNotMatch(ui, /data-testid="immogr-search-category"/);
  assert.match(ui, /immogr-search-fact/);
  assert.match(ui, /category, sourceIds: selectedSourceIds/);
  assert.match(ui, /data-testid="immogr-candidate-cards"/);
  assert.match(ui, /canonicalUrl: current\.canonicalUrl \|\| importedSourceUrl/);
  assert.match(ui, /immogr-listing-facts/);
  assert.match(ui, /lead\.locality \|\| '—'/);
  assert.match(ui, /lead\.rooms != null/);
  assert.match(ui, /Open listing ↗/);
  assert.doesNotMatch(ui, /Matches your search|Details to check|What we know about this listing|className=\"immogr-listing-price\"/);
  assert.match(routes, /\/api\/immogr\/search/);
  assert.match(ui, /data-testid="immogr-manual-category"/);
  assert.match(ui, /data-testid="immogr-local-research-card"/);
  assert.match(ui, /data-testid="immogr-saved-research-cards"/);
  assert.match(ui, /Human-observed · unverified/);
  assert.match(routes, /resultCategory = String\(body\.resultCategory \|\| 'direct_rental'\)/);
  assert.match(routes, /result_category, page_title/);
  assert.match(routes, /3.5–5.5 rooms/);
  assert.doesNotMatch(routes, /private-owner evidence and direct contact evidence/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS result_category/);
  assert.match(migration, /DEFAULT 'unknown'/);
  assert.match(migration, /private_owner_prospect/);
  assert.doesNotMatch(migration, /immofinder_|DROP TABLE|TRUNCATE/i);
});

test('registered sources remain selectable and Tschiertschen accommodation sources enter discovery',()=>{
 const registry=JSON.parse(read('config/immogr/sources.json'));
 assert.equal(registry.sources.length,40);
 assert.ok(registry.sources.every(source=>source.homepageUrl));
 assert.ok(registry.sources.every(source=>!Object.hasOwn(source,'searchMode')));
 const routes=read('server/immogr/index.ts');
 assert.match(routes,/const directPollSources = searchableSources\.map/);
 assert.match(routes,/isRentalDiscoverySource/);
 assert.match(routes,/rentalDiscoveryExcludedIds/);
 assert.doesNotMatch(routes,/source\.searchMode/);
});

test('public-page smoke checks are robots-compliant and never call paid search providers',()=>{
 const smoke=read('scripts/immogr-public-smoke.mjs');
 assert.match(smoke,/respectRobots:true/);
 assert.match(smoke,/providerCalls:0/);
 assert.match(smoke,/paidCalls:0/);
 assert.doesNotMatch(smoke,/SERPER_API_KEY|GEMINI_API_KEY|fetchSerperDigest|fetchWebSearchDigest/);
});
test('ImmoGR stores a bounded, authenticated tablet layout snapshot for each completed search run', () => {
  const routes = read('server/immogr/index.ts');
  const ui = read('src/ImmoGR.tsx');
  const capture = ui.slice(ui.indexOf('async function saveUiSnapshot'), ui.indexOf('async function discover'));
  const migration = read('migrations/041_immogr_ui_snapshots.sql').toLowerCase();
  assert.ok(migration.includes('create table if not exists immogr_ui_snapshots'));
  assert.ok(migration.includes('run_id uuid primary key references immogr_runs(id)'));
  assert.ok(migration.includes('snapshot jsonb not null'));
  assert.ok(routes.includes('/api/immogr/runs/:runId/ui-snapshot'));
  assert.ok(routes.includes('requireOwner(req, res)'));
  assert.ok(routes.includes('serialized.length > 48 * 1024'));
  assert.ok(routes.includes('ON CONFLICT (run_id) DO UPDATE'));
  assert.ok(ui.includes('saveUiSnapshot(String(body.runId || runId), { ...requestBody, localityIds: selectedLocalityIds })'));
  const snapshotCall = ui.indexOf('await saveUiSnapshot(String(body.runId || runId), { ...requestBody, localityIds: selectedLocalityIds })');
  assert.ok(ui.lastIndexOf('setSearching(false)', snapshotCall) >= 0, 'capture must follow the completed-search UI state');
  assert.ok(capture.includes('getBoundingClientRect()'));
  assert.ok(capture.includes('visualViewport'));
  assert.ok(capture.includes('devicePixelRatio'));
  assert.ok(capture.includes('expandedSections'));
  assert.ok(capture.includes("card.querySelector('.immogr-listing-facts')"));
  assert.ok(capture.includes("card.querySelector('a')"));
  assert.doesNotMatch(capture, /querySelector\('h3'|immogr-card-badge/);
  assert.ok(ui.includes('immogr-ui-snapshot-status'));
  assert.ok(capture.includes('screenshot: { captured: false'));
  assert.doesNotMatch(capture, /outerHTML|innerHTML/);
});

test('ImmoGR catalogue pages expand to detail fetches and result cards stay in one column',()=>{
 const routes=read('server/immogr/index.ts'),extractor=read('server/immogr/deterministic-extractor.ts'),ui=read('src/ImmoGR.tsx');
 assert.ok(extractor.includes('export function extractImmoGRDetailLinks'));
 assert.ok(extractor.includes('export function isImmoGRCatalogPageUrl'));
 assert.ok(routes.includes('extractImmoGRDetailLinks('));
 assert.ok(routes.includes("status:'catalog_expanded'"));
 assert.ok(routes.includes('catalog_without_detail_links'));
 assert.ok(routes.includes('detailLinksDiscovered'));
 assert.ok(ui.includes('grid-template-columns: minmax(0, 1fr) !important'));
 assert.ok(ui.includes('discoveryLeads: discoveredLeads, discoveryRequestId: discovery.requestId, discoveryDiagnostics: discovery.diagnostics || null, maxPages: 5000'));
});

test('ImmoGR persists discovery URLs before page fetch and sorts by publication date with first-seen fallback', () => {
  const routes = read('server/immogr/index.ts');
  const ui = read('src/ImmoGR.tsx');
  const migration = read('migrations/042_immogr_discovery_persistence_and_sort.sql').toLowerCase();
  assert.match(migration, /add column if not exists listing_title/);
  assert.match(migration, /add column if not exists published_at/);
  assert.match(routes, /discovery_lead_saved/);
  assert.match(routes, /discoverySavedCount/);
  assert.ok(routes.includes('COALESCE(l.published_at,l.first_seen_at) DESC'));
  assert.ok(routes.includes('l.listing_title AS title'));
  assert.ok(ui.includes("fetch('/api/immogr/listings?limit=100'"));
  assert.ok(ui.includes('item.title || item.displayTitle'));
  assert.ok(ui.includes('setLeads(saved.map((item: any) =>'));
  assert.ok(ui.includes('publishedAt: item.publishedAt || null'));
  assert.ok(ui.includes('firstSeenAt: item.firstSeenAt || null'));
  assert.ok(routes.includes('COALESCE(l.published_at,l.first_seen_at) DESC'));
});

test('ImmoGR migration backfills historical rental cards from UI snapshots without sale results', () => {
  const migration = read('migrations/043_immogr_backfill_previous_search_cards.sql').toLowerCase();
  assert.match(migration, /jsonb_array_elements/);
  assert.match(migration, /visiblecards/);
  assert.match(migration, /listing_title/);
  assert.match(migration, /rent\|mieten\|location\|affitto/);
  assert.match(migration, /buy\|kaufen\|acheter\|vendita/);
  assert.match(migration, /on conflict \(canonical_url\)/);
});

test('qualification-state schema permits the strict qualified_candidate publication state',()=>{
 const sql=read('migrations/057_immogr_qualification_state_contract.sql');
 assert.match(sql,/DROP CONSTRAINT IF EXISTS immogr_listings_qualification_state_check/);
 assert.match(sql,/qualified_candidate/);
 assert.match(sql,/rejected/);
});

test('legacy snapshot backfills are archived as discovery leads, never published listing rows',()=>{
 const sql=read('migrations/056_immogr_archive_snapshot_backfills.sql');
 assert.match(sql,/INSERT INTO immogr_discovery_leads/);
 assert.match(sql,/historical_snapshot_import/);
 assert.match(sql,/'historical_snapshot_import','unverified'/);
 assert.match(sql,/UPDATE immogr_listings/);
 assert.match(sql,/qualification_state='rejected'/);
});

test('ImmoGR migration retires saved catalogue false positives and feed excludes rejected records', () => {
  const migration=read('migrations/045_immogr_catalogue_cleanup_like.sql').toLowerCase();
  const routes=read('server/immogr/index.ts');
  assert.match(migration,/update immogr_listings/);
  assert.match(migration,/qualification_state = 'rejected'/);
  assert.match(migration,/realadvisor/);
  assert.match(migration,/homegate/);
  assert.match(migration,/immoscout24/);
  assert.match(migration,/graubuenden/);
  assert.ok(routes.includes("l.qualification_state='qualified_candidate'"));
  assert.ok(routes.includes("allowed.canton_code='GR'"));
  assert.ok(routes.includes("e.field_name IN ('rentalOffer','locality','propertyType','rooms','priceAmount','currency','pricePeriod')"));
});

test('ImmoGR recognizes locality-specific and canton-wide rental catalogues', () => {
  for (const url of [
    'https://realadvisor.ch/de/mieten/7000-chur/wohnung',
    'https://realadvisor.ch/de/mieten/kanton-graubunden/wohnung',
    'https://www.immoscout24.ch/de/wohnung/mieten/ort-chur',
    'https://www.homegate.ch/mieten/wohnung/ort-peist'
  ]) assert.equal(isImmoGRCatalogPageUrl(url), true, url);
});

test('ImmoGR normalizer refuses catalogue and informational pages as individual rental listings', () => {
  const cases = [
    'https://realadvisor.ch/de/mieten/7000-chur/wohnung',
    'https://realadvisor.ch/de/mieten/kanton-graubunden/wohnung',
    'https://www.chur.graubuenden.ch/de/buchen/unterkuenfte/langzeitvermieter'
  ];
  const raw = {pageType:'listing_detail',pageTitle:'Wohnung mieten in Chur',candidates:[{
    title:'Wohnung mieten in Chur',url:cases[0],locality:'Chur',propertyType:'apartment',
    priceAmount:1650,currency:'CHF',pricePeriod:'month',
    evidence:[{field:'title',quote:'Wohnung mieten in Chur'},{field:'locality',quote:'Chur locality'},{field:'priceAmount',quote:'CHF 1650'},{field:'currency',quote:'CHF 1650'},{field:'pricePeriod',quote:'1650 CHF pro Monat'}]
  }]};
  for (const pageUrl of cases) {
    const result=normalizeImmoGRListingAnalysis(raw,{
      pageUrl,sourceHost:new URL(pageUrl).hostname.replace(/^www\\./,''),pageText:'Wohnung mieten in Chur CHF 1650 pro Monat',
      category:'direct_rental',localities:[{id:'chur',name:'Chur'}],allowedLinks:[]
    });
    assert.equal(result.candidates.length,0,pageUrl);
    assert.equal(result.rejectedCandidateCount,1,pageUrl);
  }
});


test('Serper query list prioritizes selected locality before nearby alternatives',()=>{
 const routes=read('server/immogr/index.ts');
 assert.match(routes,/const primaryQueries=searchableSources\.map/);
 assert.match(routes,/const fallbackQueries=fallbackLocalityTerms\?fallbackSources\.map/);
 assert.match(routes,/const extraQueries=\[\.\.\.primaryQueries,\.\.\.fallbackQueries\]\.slice\(0,45\)/);
});
test('Tschiertschen benchmark discovery includes tourism and owner-accommodation sources without relaxing listing admission',()=>{
  const routes=read('server/immogr/index.ts');
  const registry=JSON.parse(read('config/immogr/sources.json'));
  assert.match(routes,/rentalDiscoveryCategories/);
  assert.match(routes,/holiday_rental/);
  assert.match(routes,/tourism_provider_directory/);
  assert.match(routes,/public_document_archive/);
  assert.match(routes,/municipal_public_records/);
  assert.match(routes,/isRentalDiscoverySource/);
  assert.match(routes,/clearly_not_relevant_accommodation/);
  assert.match(read('src/ImmoGR.tsx'),/Discover all accommodation in Tschiertschen/);
  assert.match(read('src/ImmoGR.tsx'),/useState<string\[\]>\(\['tschiertschen'\]\)/);
  assert.match(read('src/ImmoGR.tsx'),/setSelectedSourceIds\(next\.map\(\(source: ManualSource\) => source\.id\)\)/);
  assert.match(routes,/Ferienwohnung/);
  assert.doesNotMatch(routes,/-hotel -ferien/);
  assert.ok(registry.sources.some(source=>source.id==='chur_tourismus'&&source.homepageUrl==='https://shop.churtourismus.ch/Tschiertschen/ukv'));
  for(const id of ['amantes_owner_sites','ferienwohnung_tschiertschen','aux_losanges','enderdorf55','guedahof','tschiertschen_municipality','expydoc_archive']) assert.ok(registry.sources.some(source=>source.id===id&&source.discoveryDefault));
  assert.match(read('docs/IMMOGR_ACCEPTANCE_CRITERIA.md'),/all mandatory|Each mandatory fact/i);
});

test('frontend expands sparse localities and labels nearby qualified alternatives',()=>{
 const ui=read('src/ImmoGR.tsx');
 assert.match(ui,/expandImmoGRNearbyLocalities\(selectedLocalityIds\)/);
 assert.match(ui,/fallbackLocalityIds/);
 assert.match(ui,/nearbyAlternative/);
 assert.match(ui,/Nearby alternative/);
 assert.match(ui,/primaryLocalityIds/);
});
test('discovery evidence migration is additive and keeps snippets unverified',()=>{const sql=read('migrations/048_immogr_discovery_evidence.sql');assert.match(sql,/CREATE TABLE IF NOT EXISTS immogr_discovery_evidence/);assert.match(sql,/verification_state.*unverified/);assert.match(sql,/REFERENCES immogr_discovery_leads/);});


test('per-source crawl outcome migration persists structured last attempt',()=>{const sql=read('migrations/049_immogr_source_outcomes.sql');assert.match(sql,/ADD COLUMN IF NOT EXISTS last_outcome jsonb/);});


test('ImmoGR result cards show only locality, price, rooms and the original listing link',()=>{
 const ui=read('src/ImmoGR.tsx');
 const cardStart=ui.indexOf('<article className="immogr-lead-card"');
 const cardEnd=ui.indexOf('</article>)}</div>}',cardStart);
 const card=ui.slice(cardStart,cardEnd);
 assert.match(ui,/rooms\?: number \| null/);
 assert.match(card,/lead\.locality \|\| '—'/);
 assert.match(card,/lead\.priceAmount != null/);
 assert.match(card,/\(lead\.currency \|\| 'CHF'\) \+ ' '/);
 assert.match(card,/lead\.rooms != null/);
 assert.match(card,/Open listing ↗/);
 assert.doesNotMatch(card,/lead\.title|lead\.snippet|lead\.ownerClass|lead\.freshness|lead\.sourceName|lead\.evidence|lead\.propertyType|What we know about this listing|Price unknown|Details to check/);
 const routes=read('server/immogr/index.ts');
 assert.match(routes,/l\.rooms AS rooms/);
 assert.match(routes,/rooms=COALESCE\(\$11,rooms\)/);
 assert.match(routes,/rooms=COALESCE\(EXCLUDED\.rooms,immogr_listings\.rooms\)/);
});
