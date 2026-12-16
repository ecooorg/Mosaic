import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crawlRegisteredSources, extractPdfAccommodationEntries } from '../server/immogr/source-first.ts';
import { compareSourceCardsToBenchmark } from '../server/immogr/benchmark-compare.ts';
import { buildHistoricalSourceDiscoverySeeds, createImmoGRLocalityProfile, historicalDiscoverySourceFamilies } from '../server/immogr/locality-profile.ts';
import { buildPropertyIdentityCandidates, buildPropertyKey, inferRentalEpisode } from '../server/immogr/property-registry.ts';
import { extractPublicContactCandidates } from '../server/immogr/owner-contact-intelligence.ts';

test('Tschiertschen manifest defines 28 source targets and only retrieval URLs', async () => {
  const manifest = JSON.parse(await readFile(new URL('../config/immogr/tschiertschen-benchmark-targets.json', import.meta.url), 'utf8'));
  assert.equal(manifest.mode, 'source_first_benchmark');
  assert.equal(manifest.targets.length, 28);
  assert.equal(manifest.benchmarkCount, 28);
  assert.ok(manifest.targets.every((target) => target.sourceUrls.length > 0));
  assert.equal(manifest.policy.neverInjectBenchmarkRecordsIntoResults, true);
});

test('standalone crawler builds cards only from live fetched page content, never benchmark labels', async () => {
  const targets = [{
    benchmarkId: 'sample-01',
    benchmarkTitle: 'THIS EXPECTED TITLE MUST NEVER BECOME A CARD', locality: 'Tschiertschen',
    sourceUrls: [
      { label: 'public detail', url: 'https://example.com/property/1', sourceId: 'example', format: 'html' },
      { label: 'archive document', url: 'https://example.com/archive.pdf', sourceId: 'example', format: 'pdf' },
    ],
  }];
  const report = await crawlRegisteredSources(targets, {
    fetchPage: async (url) => ({
      ok: true,
      page: {
        requestedUrl: url, finalUrl: url, statusCode: 200, contentType: 'text/html',
        fetchedAt: '2026-11-30T00:00:00.000Z',
        html: '<html><head><title>Real Ferienwohnung in Tschiertschen</title></head><body><h1>Ferienwohnung Hirt</h1><p>Öffentliche Unterkunft in Tschiertschen. CHF 180 pro Nacht. 3.5 Zimmer.</p></body></html>',
        bytes: 240, contentFingerprint: 'test', redirectCount: 0, retrievalMethod: 'direct_http',
      },
    }),
  });
  assert.equal(report.summary.registeredTargets, 1);
  assert.equal(report.summary.uniqueSourceUrls, 2);
  assert.equal(report.summary.fetchedPages, 1);
  assert.equal(report.summary.unsupportedDocuments, 1);
  assert.equal(report.summary.pagesWithText, 1);
  assert.equal(report.summary.pdfDocumentsRetrieved, 0);
  assert.equal(report.summary.pdfPagesRead, 0);
  assert.equal(report.summary.pdfEntryCandidates, 0);
  assert.equal(report.cards.length, 1);
  assert.equal(report.cards[0].title, 'Ferienwohnung Hirt');
  assert.notEqual(report.cards[0].title, targets[0].benchmarkTitle);
  assert.equal(report.cards[0].locality, 'Tschiertschen');
  assert.equal(report.cards[0].priceAmount, 180);
  assert.equal(report.cards[0].pricePeriod, 'night');
  assert.equal(report.cards[0].rooms, 3.5);
  assert.equal(report.observations.find((item) => item.status === 'unsupported').reason, 'pdf_text_extraction_not_enabled');
});

test('catalogue pages expand to actual same-host detail pages without old extractor and without fetching result variants', async () => {
  const seen = [];
  const targets = [{
    benchmarkId: 'sample-catalogue',
    benchmarkTitle: 'Expected title is not used', locality: 'Tschiertschen',
    sourceUrls: [{ label: 'catalogue', url: 'https://shop.example/Tschiertschen/ukv', sourceId: 'tourism', format: 'html' }],
  }];
  const report = await crawlRegisteredSources(targets, {
    concurrency: 2,
    fetchPage: async (url) => {
      seen.push(url);
      const isDetail = url.includes('/ukv/house/');
      const html = isDetail
        ? '<html><head><title>Detail page</title></head><body><h1>Ferienhaus Alpenblick</h1><p>Tschiertschen · CHF 120 pro Nacht</p></body></html>'
        : '<html><head><title>Tschiertschen Unterkünfte</title></head><body><a href="/Tschiertschen/ukv/house/1">Ferienhaus Alpenblick</a></body></html>';
      return { ok: true, page: { requestedUrl: url, finalUrl: url, statusCode: 200, contentType: 'text/html', fetchedAt: '2026-11-30T00:00:00.000Z', html, bytes: html.length, contentFingerprint: 'test', redirectCount: 0, retrievalMethod: 'direct_http' } };
    },
  });
  assert.ok(seen.some((url) => url.includes('/ukv/house/1')));
  assert.ok(!seen.some((url) => url.includes('page=2')), 'result-page variants carry no new properties');
  assert.equal(report.cards.length, 1);
  assert.equal(report.summary.cataloguePages, 1);
  assert.equal(report.summary.pagesWithText, 2);
  assert.equal(report.summary.pagesWithCards, 1);
  assert.equal(report.cards[0].title, 'Ferienhaus Alpenblick');
});
test('detail-page language variants and fragment links collapse to one fetched card', async () => {
  const targets = [{
    benchmarkId: 'language-variants',
    benchmarkTitle: 'Reference label only', locality: 'Tschiertschen',
    sourceUrls: [{ label: 'detail', url: 'https://example.com/Tschiertschen/ukv/house/1', sourceId: 'example', format: 'html' }],
  }];
  const requested = [];
  const html = '<html><head><title>Ferienhaus Montalin</title></head><body><h1>Ferienhaus Montalin</h1><p>Tschiertschen · CHF 190 pro Nacht</p><a href="?lang=de">Deutsch</a><a href="?lang=en">English</a><a href="#photos">Photos</a></body></html>';
  const report = await crawlRegisteredSources(targets, {
    fetchPage: async (url) => {
      requested.push(url);
      return { ok: true, page: { requestedUrl: url, finalUrl: url, statusCode: 200, contentType: 'text/html', fetchedAt: '2026-11-30T00:00:00.000Z', html, bytes: html.length, contentFingerprint: 'test', redirectCount: 0, retrievalMethod: 'direct_http' } };
    },
  });
  assert.equal(report.summary.fetchedPages, 1);
  assert.equal(requested.length, 1);
  assert.equal(report.cards.length, 1);
});
test('same named accommodation from two registered hosts is represented by one card', async () => {
  const targets = [{
    benchmarkId: 'cross-source-duplicate',
    benchmarkTitle: 'Reference title', locality: 'Tschiertschen',
    sourceUrls: [
      { label: 'tourism detail', url: 'https://tourism.example/Tschiertschen/ukv/house/1', sourceId: 'tourism', format: 'html' },
      { label: 'owner page', url: 'https://owner.example/montalin', sourceId: 'owner', format: 'html' },
    ],
  }];
  const report = await crawlRegisteredSources(targets, {
    concurrency: 1,
    fetchPage: async (url) => {
      const html = '<html><body><h1>' + (url.includes('tourism') ? 'Ferienhaus Montalin' : 'Montalin') + '</h1><p>Tschiertschen · CHF 190 pro Nacht</p></body></html>';
      return { ok: true, page: { requestedUrl: url, finalUrl: url, statusCode: 200, contentType: 'text/html', fetchedAt: '2026-11-30T00:00:00.000Z', html, bytes: html.length, contentFingerprint: 'test', redirectCount: 0, retrievalMethod: 'direct_http' } };
    },
  });
  assert.equal(report.summary.fetchedPages, 2);
  assert.equal(report.cards.length, 1);
  assert.equal(report.cards[0].title, 'Ferienhaus Montalin');
});

test('legacy locality-specific crawler seeds are not used by the archive-only button', async () => {
  const runtime = await readFile(new URL('../server/immogr/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(runtime, /tschiertschen-source-seeds\.json|createImmoGRLocalityProfile|crawlRegisteredSources/);
  assert.match(runtime, /searchLocalityArchive/);
  assert.match(runtime, /github_locality_archive/);
});
test('utility pages such as booking and pricing are not turned into cards', async () => {
  const pages = ['https://owner.example/pricing.html','https://owner.example/booking.html','https://owner.example/contact.html'];
  const report = await crawlRegisteredSources([{benchmarkId:'test',benchmarkTitle:'unused',sourceUrls:pages.map((url,i)=>({label:'page',url,sourceId:'owner',format:'html'}))}],{
    concurrency:1,
    fetchPage:async url=>({ok:true,page:{requestedUrl:url,finalUrl:url,statusCode:200,contentType:'text/html',fetchedAt:'2026-11-30T00:00:00Z',html:'<html><body><h1>Ferienwohnung Jucker</h1><p>Ferienwohnung in Tschiertschen. CHF 100 pro Nacht.</p></body></html>',bytes:200,contentFingerprint:'test',redirectCount:0,retrievalMethod:'direct_http'}})
  });
  assert.equal(report.cards.length,0);
});

test('benchmark comparison is post-search matching only and reports misses plus extra cards', () => {
  const targets = [
    { benchmarkId: 'ref-1', benchmarkTitle: 'Ferienhaus Montalin' },
    { benchmarkId: 'ref-2', benchmarkTitle: 'Ferienwohnung Speranza' },
    { benchmarkId: 'ref-3', benchmarkTitle: 'Ferienwohnung Bazar' },
    { benchmarkId: 'ref-4', benchmarkTitle: 'Ferienwohnung Held' },
  ];
  const cards = [
    { id: 'live-1', title: 'Montalin', url: 'https://actual.example/montalin' },
    { id: 'live-2', title: 'Ferienwohnung Speranza', url: 'https://actual.example/speranza' },
    { id: 'pdf-row', title: 'Bächli', description: 'Bächli Simon Held-Fili address in Tschiertschen', url: 'https://actual.example/brochure.pdf' },
    { id: 'extra', title: 'Unlisted Apartment', url: 'https://actual.example/extra' },
  ];
  const comparison = compareSourceCardsToBenchmark(targets, cards);
  assert.equal(comparison.matchedCount, 3);
  assert.equal(comparison.recall, 3 / 4);
  assert.equal(comparison.matches.find(x => x.benchmarkId === 'ref-3').status, 'missing');
  assert.equal(comparison.matches.find(x => x.benchmarkId === 'ref-4').matchedCardTitle, 'Bächli');
  assert.equal(comparison.matches.find(x => x.benchmarkId === 'ref-4').matchedCardUrl, 'https://actual.example/brochure.pdf');
  assert.match(comparison.matches.find(x => x.benchmarkId === 'ref-4').matchedCardEvidence, /Held-Fili/);
  assert.equal(comparison.extraCards[0].id, 'extra');
  assert.equal(cards.length, 4, 'comparison does not mutate or create crawler cards');
});

test('PDF brochure parser derives records from the locality section, not benchmark target input', () => {
  const brochure = `TSCHIERTSCHEN
E6
Bächli Simon Held-Fili
Bächli 58, 7064 Tschiertschen
W
4
120
6
E5
Bazar Kathrin & Silvio Brüesch
Bächli 34, 7064 Tschiertschen
W
4½
77
5
G6
Ob der Mühle Michael Hiepler
Am Wolsbach 10, D-53229 Bonn
W
5
140
8
Praden
P1
Praden Lagerhaus
7050 Praden
`;
  const entries = extractPdfAccommodationEntries(brochure, ['Tschiertschen','Praden']);
  assert.ok(entries.some(entry => entry.title === 'Bächli' && /Held-Fili/.test(entry.excerpt)));
  assert.ok(entries.some(entry => entry.title === 'Bazar'));
  assert.ok(entries.some(entry => entry.title === 'Ob der Mühle'));
  assert.ok(entries.some(entry => entry.title === 'Praden'));
  assert.equal(entries.some(entry => entry.title === 'Chur'), false);
});

test('archive-only button has no active discovery-seed or crawler path', async () => {
  const runtime = await readFile(new URL('../server/immogr/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(runtime, /readFileSync\(seedPath|seedRegistry\.seeds|createImmoGRLocalityProfile|crawlRegisteredSources/);
  assert.match(runtime, /searchLocalityArchive/);
  assert.match(runtime, /externalSearchProvidersInvoked: false/);
});

const SHOP_PAGE = (url, html) => ({ ok: true, page: { requestedUrl: url, finalUrl: url, statusCode: 200, contentType: 'text/html', fetchedAt: '2026-12-01T00:00:00.000Z', html, bytes: html.length, contentFingerprint: 'test', redirectCount: 0, retrievalMethod: 'direct_http' } });

test('regression 2026-12-01: a /ukv/house/ detail page with several links and the locality name becomes a card, not a catalogue', async () => {
  const seen = [];
  const detailHtml = '<html><head><title>Ferienwohnung Hirt</title></head><body><h1>Ferienwohnung Hirt</h1><p>Unterkünfte in Tschiertschen. 4.5 Zimmer. CHF 150 pro Nacht. Chur Tourismus, 7000 Chur.</p>'
    + '<a href="/Tschiertschen/ukv/contact/TDS1">Kontakt</a><a href="/Tschiertschen/ukv/result/?page=2">Weitere Unterkünfte</a><a href="/Tschiertschen/ukv/house/TDS2">Ferienhaus Montalin</a><a href="/Tschiertschen/ukv/search?lang=en">Suche</a></body></html>';
  const report = await crawlRegisteredSources([{ benchmarkId: 'x', benchmarkTitle: 'Tschiertschen', sourceUrls: [{ label: 'detail', url: 'https://shop.example/Tschiertschen/ukv/house/TDS1', sourceId: 'shop', format: 'html' }] }], {
    fetchPage: async (url) => { seen.push(url); return SHOP_PAGE(url, detailHtml); },
  });
  assert.equal(report.cards.length, 1, 'the detail page produces a card');
  assert.equal(report.cards[0].title, 'Ferienwohnung Hirt');
  assert.equal(report.cards[0].rooms, 4.5);
  assert.equal(report.observations[0].cardCreated, true);
  assert.equal(report.summary.cataloguesExpanded, 0, 'a detail page is never counted or expanded as a catalogue');
  assert.deepEqual(seen, ['https://shop.example/Tschiertschen/ukv/house/TDS1'], 'links on a detail page are not followed');
});

test('regression 2026-12-01: property detail links are fetched before other discovered links and variants are skipped', async () => {
  const seen = [];
  const catalogue = '<html><head><title>Tschiertschen Unterkünfte</title></head><body>'
    + '<a href="/Tschiertschen/ukv/contact/A">k</a><a href="/Tschiertschen/ukv/result/?map=1">m</a><a href="/Tschiertschen/ukv/ukv_result_order/5">o</a>'
    + '<a href="https://owner.example/ferienwohnung-tschiertschen">Ferienwohnung Tschiertschen</a>'
    + '<a href="/Tschiertschen/ukv/house/TDS9">Ferienhaus Neun</a></body></html>';
  await crawlRegisteredSources([{ benchmarkId: 'x', benchmarkTitle: 'Tschiertschen', sourceUrls: [{ label: 'cat', url: 'https://shop.example/Tschiertschen/ukv/search?globalReset=1', sourceId: 'shop', format: 'html' }] }], {
    concurrency: 1,
    fetchPage: async (url) => { seen.push(url); return SHOP_PAGE(url, url.includes('/house/') ? '<html><head><title>Ferienhaus Neun</title></head><body><h1>Ferienhaus Neun</h1><p>Tschiertschen</p></body></html>' : catalogue); },
  });
  assert.equal(seen[1], 'https://shop.example/Tschiertschen/ukv/house/TDS9', 'detail page comes right after the catalogue');
  assert.ok(!seen.some((u) => /contact|map=1|ukv_result_order/.test(u)));
});

test('regression 2026-12-01: platform index pages such as an Airbnb stays list do not become accommodation cards', async () => {
  const html = '<html><head><title>Vacation rentals in Tschiertschen</title></head><body><h1>Vacation rentals in Tschiertschen</h1><p>Ferienunterkünfte in Tschiertschen-Praden. 2 rooms.</p></body></html>';
  const report = await crawlRegisteredSources([{ benchmarkId: 'x', benchmarkTitle: 'Tschiertschen', sourceUrls: [{ label: 'search', url: 'https://www.airbnb.com/tschiertschen-chur-switzerland/stays', sourceId: 'web_search_html', format: 'html' }] }], {
    fetchPage: async (url) => SHOP_PAGE(url, html),
  });
  assert.equal(report.cards.length, 0);
  assert.equal(report.observations[0].reason, 'aggregator_index_page_no_card');
});


test('P132.6 catalogue pagination is followed after detail pages while sort and language variants are skipped', async () => {
  const seen = [];
  const base = 'https://shop.example/Tschiertschen/ukv/search?globalReset=1';
  const report = await crawlRegisteredSources([{ benchmarkId: 'pagination', benchmarkTitle: 'unused', locality: 'Tschiertschen', sourceUrls: [{ label: 'catalogue', url: base, sourceId: 'shop', format: 'html' }] }], {
    concurrency: 1,
    fetchPage: async (url) => {
      seen.push(url);
      if (url.includes('page=2')) return SHOP_PAGE(url, '<html><head><title>Tschiertschen Unterkünfte Seite 2</title></head><body><a href="/Tschiertschen/ukv/house/2">Ferienhaus Zwei</a></body></html>');
      if (url.includes('/house/')) { const title = url.endsWith('/2') ? 'Ferienhaus Objekt Zwei' : 'Ferienhaus Objekt Eins'; return SHOP_PAGE(url, '<html><head><title>' + title + '</title></head><body><h1>' + title + '</h1><p>Unterkunft in Tschiertschen.</p></body></html>'); }
      return SHOP_PAGE(url, '<html><head><title>Tschiertschen Unterkünfte</title></head><body><a href="/Tschiertschen/ukv/house/1">Ferienhaus Eins</a><a rel="next" href="?globalReset=1&amp;page=2">Weiter</a><a href="?globalReset=1&amp;sort=price">Preis sortieren</a><a href="?globalReset=1&amp;lang=en">English</a></body></html>');
    },
  });
  assert.ok(seen.indexOf('https://shop.example/Tschiertschen/ukv/house/1') < seen.indexOf('https://shop.example/Tschiertschen/ukv/search?globalReset=1&page=2'));
  assert.ok(seen.includes('https://shop.example/Tschiertschen/ukv/search?globalReset=1&page=2'));
  assert.equal(seen.some(url => /sort=price|lang=en/.test(url)), false);
  assert.equal(report.cards.length, 2);
});

test('locality gate blocks fetched detail pages for a different selected settlement', async () => {
  const report = await crawlRegisteredSources([{ benchmarkId: 'scope', benchmarkTitle: 'scope', locality: 'Tschiertschen', excludedLocalities: ['Malix'], sourceUrls: [{ label: 'detail', url: 'https://owner.example/listing/1', sourceId: 'owner', format: 'html' }] }], {
    fetchPage: async url => SHOP_PAGE(url, '<html><head><title>Ferienwohnung Malix</title></head><body><h1>Ferienwohnung Malix</h1><p>Apartment in Malix.</p></body></html>'),
  });
  assert.equal(report.cards.length, 0);
  assert.equal(report.observations[0].cardCreated, false);
});

test('catalogue fan-out keeps target-local direct property pages and drops foreign towns and aggregator indexes', async () => {
  const seen = [];
  const catalogue = '<html><head><title>Tschiertschen accommodations</title></head><body><p>Local accommodation in Tschiertschen.</p>'
    + '<a href="https://owner.example/ferienwohnung-tschiertschen">Ferienwohnung Tschiertschen</a>'
    + '<a href="https://owner.example/ferienwohnung-malix">Ferienwohnung Malix</a>'
    + '<a href="https://www.booking.com/search?city=123">Ferienwohnung Tschiertschen</a></body></html>';
  const report = await crawlRegisteredSources([{ benchmarkId: 'scope', benchmarkTitle: 'scope', locality: 'Tschiertschen', excludedLocalities: ['Malix'], sourceUrls: [{ label: 'catalogue', url: 'https://tourism.example/Tschiertschen/ukv/search', sourceId: 'tourism', format: 'html' }] }], {
    concurrency: 1,
    fetchPage: async url => { seen.push(url); return url.includes('owner.example') ? SHOP_PAGE(url, '<html><head><title>Ferienwohnung Tschiertschen</title></head><body><h1>Ferienwohnung Tschiertschen</h1><p>In Tschiertschen.</p></body></html>') : SHOP_PAGE(url, catalogue); },
  });
  assert.ok(seen.includes('https://owner.example/ferienwohnung-tschiertschen'));
  assert.ok(!seen.includes('https://owner.example/ferienwohnung-malix'));
  assert.ok(!seen.some(url => url.includes('booking.com')));
  assert.equal(report.cards.length, 1);
});

test('PATCH 2 locality profile creates historical-first independent discovery seeds without portal-first searches', () => {
  const locality = { id: 'tschiertschen', name: 'Tschiertschen', canton: 'GR', group: 1 };
  const profile = createImmoGRLocalityProfile(locality, {
    aliases: ['Tschiertschen-Praden'],
    excludedLocalities: ['Praden', 'Chur'],
    researchStartYear: 2006,
    researchEndYear: 2026,
  });
  assert.equal(profile.canonicalName, 'Tschiertschen');
  assert.deepEqual(profile.aliases, ['Tschiertschen-Praden']);
  assert.deepEqual(profile.excludedLocalities, ['Praden', 'Chur']);
  assert.equal(profile.researchStartYear, 2006);
  assert.equal(profile.researchEndYear, 2026);
  assert.equal(profile.boundaryPolicy, 'canonical_locality_only');
  assert.equal(profile.sourcePriority[0], 'historical_accommodation_directory');
  const seeds = buildHistoricalSourceDiscoverySeeds(profile);
  assert.equal(seeds.length, historicalDiscoverySourceFamilies.reduce((n, family) => n + family.queryTerms.length, 0) * 2);
  assert.ok(seeds.some(seed => seed.sourceId === 'historical_brochure' && /Unterkunftsbroschüre/.test(seed.label)));
  assert.ok(seeds.some(seed => seed.sourceId === 'public_historical_pdf' && /PDF/.test(seed.label)));
  assert.ok(seeds.some(seed => seed.sourceId === 'web_archive'));
  assert.ok(seeds.some(seed => seed.sourceId === 'owner_website_history'));
  assert.ok(seeds.every(seed => seed.format === 'html' && seed.url.startsWith('https://html.duckduckgo.com/html/?q=')));
  assert.ok(seeds.every(seed => !/(?:airbnb|booking|vrbo|holidu|tripadvisor|fewo-direkt|expedia)/i.test(seed.url)));
  assert.ok(seeds.every(seed => decodeURIComponent(new URL(seed.url).searchParams.get('q')).includes('2006-2026')));
});

test('PATCH 2 discovery profiles preserve canonical locality while aliases are optional and de-duplicated', () => {
  const profile = createImmoGRLocalityProfile({ id: 'malix', name: 'Malix', canton: 'GR', group: 1 }, {
    aliases: ['Malix', 'Malix', 'MALIX'],
    researchStartYear: 2020,
    researchEndYear: 2026,
  });
  assert.deepEqual(profile.aliases, []);
  assert.deepEqual(profile.excludedLocalities, []);
  const seeds = buildHistoricalSourceDiscoverySeeds(profile);
  assert.equal(seeds.length, historicalDiscoverySourceFamilies.reduce((n, family) => n + family.queryTerms.length, 0));
  assert.ok(seeds.every(seed => decodeURIComponent(new URL(seed.url).searchParams.get('q')).includes('"Malix"')));
});


test('PATCH 4: stable property key uses normalized name and exact locality, not source URL', () => {
  assert.equal(buildPropertyKey('Ferienwohnung Montalin', 'Tschiertschen'), buildPropertyKey('Montalin Apartment', 'Tschiertschen'));
  assert.notEqual(buildPropertyKey('Montalin', 'Tschiertschen'), buildPropertyKey('Montalin', 'Praden'));
});

test('PATCH 4: separate rental episodes are attached to one property and evidence stays source-specific', () => {
  const cards = [
    { id:'a', title:'Ferienwohnung Montalin', url:'https://tourism.example/a', host:'tourism.example', locality:'Tschiertschen', priceText:'CHF 150/night', priceAmount:150, currency:'CHF', pricePeriod:'night', rooms:3.5, excerpt:'Ferienwohnung Montalin in Tschiertschen, winter season 2022/23, CHF 150 per Nacht', sourceId:'tourism', httpStatus:200, fetchedAt:'2026-11-30T00:00:00Z', sourceUrls:['https://tourism.example/a'] },
    { id:'b', title:'Montalin Apartment', url:'https://owner.example/montalin', host:'owner.example', locality:'Tschiertschen', priceText:'CHF 1200/month', priceAmount:1200, currency:'CHF', pricePeriod:'month', rooms:3.5, excerpt:'Apartment Montalin available for long term rental from 2024, CHF 1200 per month', sourceId:'owner', httpStatus:200, fetchedAt:'2026-12-01T00:00:00Z', sourceUrls:['https://owner.example/montalin'] },
  ];
  const candidates=buildPropertyIdentityCandidates(cards);
  assert.equal(candidates.length,1);
  assert.equal(candidates[0].sourceUrls.length,2);
  assert.equal(candidates[0].rentalEpisodes.length,2);
  assert.equal(candidates[0].rentalEpisodes[0].rentalFormat,'tourist');
  assert.equal(candidates[0].rentalEpisodes[0].periodLabel,'2022/23');
  assert.equal(candidates[0].rentalEpisodes[1].rentalFormat,'long_term');
  assert.equal(candidates[0].rentalEpisodes[1].pricePeriod,'month');
});

test('PATCH 4: single-source evidence is retained without inferring an exact rental period', () => {
  const episode=inferRentalEpisode({sourceId:'archive',sourceUrl:'https://archive.example/file.pdf',observedAt:'2026-12-01T00:00:00Z',priceAmount:null,currency:null,pricePeriod:null,excerpt:'Historic accommodation directory entry for a chalet in Tschiertschen'});
  assert.equal(episode.rentalFormat,'unknown');
  assert.equal(episode.periodLabel,null);
  assert.equal(episode.evidenceQuote.includes('Historic accommodation directory'),true);
});


test('PATCH 5: public contact extraction classifies explicit owner vs intermediary evidence', () => {
  const property={propertyKey:'chalet|tschiertschen',displayName:'Chalet',locality:'Tschiertschen',identityConfidence:'title_locality_match',sourceUrls:['https://owner.example/chalet'],rentalEpisodes:[]};
  const observations=[
    {requestedUrl:'https://owner.example/chalet',finalUrl:'https://owner.example/chalet',sourceId:'owner-site',label:'owner page',status:'retrieved',httpStatus:200,observedAt:'2026-11-30T00:00:00Z',pageText:'Private Vermieterin und Eigentümerin. Kontakt: owner@example.ch, +41 79 123 45 67.'},
    {requestedUrl:'https://tourism.example/catalog',finalUrl:'https://tourism.example/catalog',sourceId:'tourism',label:'catalog',status:'retrieved',httpStatus:200,observedAt:'2026-11-30T00:00:00Z',pageText:'Tourismusbüro: info@example.ch'}
  ];
  const contacts=extractPublicContactCandidates([property],observations);
  assert.equal(contacts.length,2);
  assert.ok(contacts.every(item=>item.role==='owner_landlord' && item.directness==='direct_owner_contact'));
  assert.ok(contacts.every(item=>item.sourceUrl==='https://owner.example/chalet'));
  assert.ok(contacts.some(item=>item.contactType==='email' && item.contactValue==='owner@example.ch'));
  assert.ok(contacts.some(item=>item.contactType==='phone' && item.contactValue==='+41791234567'));
});

test('PATCH 5: catalogue contact is only linked when the property source URL matches; no owner inference', () => {
  const property={propertyKey:'apartment|tschiertschen',displayName:'Apartment',locality:'Tschiertschen',identityConfidence:'title_locality_match',sourceUrls:['https://archive.example/catalog.pdf'],rentalEpisodes:[]};
  const observations=[{requestedUrl:'https://archive.example/catalog.pdf',finalUrl:'https://archive.example/catalog.pdf',sourceId:'archive',label:'brochure',status:'retrieved',httpStatus:200,observedAt:'2026-11-30T00:00:00Z',pageText:'Tourismusbüro archive publisher: info@example.ch'}];
  const contacts=extractPublicContactCandidates([property],observations);
  assert.equal(contacts.length,1);
  assert.equal(contacts[0].role,'tourism_office');
  assert.equal(contacts[0].directness,'intermediary_contact');
  assert.equal(contacts[0].roleConfidence,'explicit_text');
});


test('P0: challenge/search-engine pages and HTTP 202 responses never become property cards', async () => {
  const report = await crawlRegisteredSources([{benchmarkId:'challenge',benchmarkTitle:'Tschiertschen',locality:'Tschiertschen',sourceUrls:[{label:'search',url:'https://html.duckduckgo.com/html/?q=ferienwohnung',sourceId:'search',format:'html'}]}], {
    fetchPage: async url => ({ok:true,page:{requestedUrl:url,finalUrl:url,statusCode:202,contentType:'text/html',fetchedAt:'2026-12-01T00:00:00Z',html:'<html><body>challenge</body></html>',bytes:30,contentFingerprint:'x',redirectCount:0}}),
  });
  assert.equal(report.cards.length,0);
  assert.equal(report.summary.fetchedPages,0);
  assert.equal(report.observations[0].reason,'async_or_challenge_response');
});

test('P0: a Chur dwelling is rejected when Tschiertschen appears only in page breadcrumbs', async () => {
  const html='<html><body><nav>Tschiertschen › Unterkünfte</nav><h1>Ferienwohnung Caluori</h1><main><p>Ferienwohnung in Chur, 7000 Chur. Vermietung als Ferienwohnung.</p></main></body></html>';
  const report=await crawlRegisteredSources([{benchmarkId:'geo',benchmarkTitle:'Tschiertschen',locality:'Tschiertschen',excludedLocalities:['Chur'],sourceUrls:[{label:'detail',url:'https://owner.example/ferienwohnung-caluori',sourceId:'owner',format:'html'}]}],{fetchPage:async url=>SHOP_PAGE(url,html)});
  assert.equal(report.cards.length,0);
  assert.equal(report.summary.qualificationRejected,1);
});

test('P0: a Praden dwelling is not silently relabelled as Tschiertschen', async () => {
  const html='<html><body><h1>Walserhaus</h1><p>Ferienhaus in Inner Praden. Vermietung als Ferienunterkunft.</p></body></html>';
  const report=await crawlRegisteredSources([{benchmarkId:'geo',benchmarkTitle:'Tschiertschen',locality:'Tschiertschen',excludedLocalities:['Praden'],sourceUrls:[{label:'detail',url:'https://owner.example/walserhaus',sourceId:'owner',format:'html'}]}],{fetchPage:async url=>SHOP_PAGE(url,html)});
  assert.equal(report.cards.length,0);
});

test('P0: only a property with residential-unit, rental and property-locality evidence becomes a card', async () => {
  const html='<html><body><nav>Directory / Tschiertschen</nav><h1>Ferienwohnung Alpenblick</h1><main><p>Ferienwohnung Alpenblick in Tschiertschen, 7064. CHF 180 pro Nacht. 3 Zimmer.</p></main></body></html>';
  const report=await crawlRegisteredSources([{benchmarkId:'qualified',benchmarkTitle:'Tschiertschen',locality:'Tschiertschen',sourceUrls:[{label:'historic accommodation directory',url:'https://owner.example/alpenblick',sourceId:'owner',format:'html'}]}],{fetchPage:async url=>SHOP_PAGE(url,html)});
  assert.equal(report.cards.length,1);
  assert.equal(report.cards[0].qualification,'evidence_qualified');
  assert.equal(report.cards[0].evidenceType,'live_detail');
});


test('P0: a successful search-engine page is discovery-only and can enqueue a direct locality source', async () => {
  const seen=[];
  const report=await crawlRegisteredSources([{benchmarkId:'search',benchmarkTitle:'Tschiertschen',locality:'Tschiertschen',sourceUrls:[{label:'search',url:'https://html.duckduckgo.com/html/?q=ferienwohnung+tschiertschen',sourceId:'search',format:'html'}]}],{
    concurrency:1,
    fetchPage:async url=>{
      seen.push(url);
      if(url.includes('duckduckgo')) return SHOP_PAGE(url,'<html><body><a href="https://owner.example/ferienwohnung-alpenblick">Ferienwohnung Alpenblick Tschiertschen</a></body></html>');
      return SHOP_PAGE(url,'<html><body><h1>Ferienwohnung Alpenblick</h1><p>In Tschiertschen. CHF 180 pro Nacht.</p></body></html>');
    },
  });
  assert.ok(seen.some(url=>url==='https://owner.example/ferienwohnung-alpenblick'));
  assert.equal(report.cards.length,1);
  assert.equal(report.cards[0].host,'owner.example');
});

test('P0: a one-entry historical PDF is treated as a catalogue and its qualified record is retained', async () => {
  const text=`TSCHIERTSCHEN\nE6\nBächli Simon Held-Fili\nBächli 58, 7064 Tschiertschen\nW\n4\n120`;
  const entries=extractPdfAccommodationEntries(text,['Tschiertschen'],[]);
  assert.equal(entries.length,1);
  assert.equal(entries[0].title,'Bächli');
});
