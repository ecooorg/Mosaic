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
test('discovery evidence migration is additive and keeps snippets unverified',()=>{const sql=read('migrations/048_immogr_discovery_evidence.sql');assert.match(sql,/CREATE TABLE IF NOT EXISTS immogr_discovery_evidence/);assert.match(sql,/verification_state.*unverified/);assert.match(sql,/REFERENCES immogr_discovery_leads/);});


test('per-source crawl outcome migration persists structured last attempt',()=>{const sql=read('migrations/049_immogr_source_outcomes.sql');assert.match(sql,/ADD COLUMN IF NOT EXISTS last_outcome jsonb/);});
