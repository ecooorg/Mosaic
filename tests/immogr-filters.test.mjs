import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeFilters, formatPriceText, toPropertyDisplayModel, filterPropertyCards, registryStaleSince } from '../src/immogr/property-display-model.ts';

const cards = [
  { id: 'a', title: 'Small', locality: 'A', rooms: 2, askingRentCHF: 1200, areaSqm: 48 },
  { id: 'b', title: 'Family', locality: 'B', rooms: 4, priceText: "CHF 2'400 / month", areaSqm: 105 },
  { id: 'c', title: 'Large', locality: 'A', rooms: 5, priceText: 'CHF 3,100', areaSqm: 150 },
  { id: 'd', title: 'Unknown', locality: 'B', rooms: null, priceText: null, areaSqm: null, areaSqmReported: 80 },
  { id: 'e', title: 'Three', locality: 'A', rooms: 3 },
  { id: 'f', title: 'Three and a half', locality: 'A', rooms: 3.5 },
  { id: 'g', title: 'Four and a half', locality: 'A', rooms: 4.5 },
  { id: 'h', title: 'Five and a half', locality: 'A', rooms: 5.5 },
];

test('ImmoGR filters inclusive room ranges, including half-room values', () => {
  assert.deepEqual(filterPropertyCards(cards, { minRooms: 3, maxRooms: 5 }).map(card => card.id), ['b', 'c', 'e', 'f', 'g']);
  assert.deepEqual(filterPropertyCards(cards, { minRooms: 3.5 }).map(card => card.id), ['b', 'c', 'f', 'g', 'h']);
  assert.deepEqual(filterPropertyCards(cards, { maxRooms: 3.5 }).map(card => card.id), ['a', 'e', 'f']);
});

test('ImmoGR filters CHF price ranges from numeric and formatted price fields', () => {
  assert.deepEqual(filterPropertyCards(cards, { minPrice: 1500, maxPrice: 2500 }).map(card => card.id), ['b']);
});

test('ImmoGR filters only known dwelling area and does not mistake reported/building area for it', () => {
  assert.deepEqual(filterPropertyCards(cards, { minArea: 50, maxArea: 120 }).map(card => card.id), ['b']);
});

test('combined filters intersect and unknown values are excluded only while that field is filtered', () => {
  assert.deepEqual(filterPropertyCards(cards, { minRooms: 4, maxRooms: 4.5, minPrice: 2000, minArea: 100 }).map(card => card.id), ['b']);
  assert.deepEqual(filterPropertyCards(cards, {}).map(card => card.id), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
});

test('ImmoGR all-locality screen exposes settings, apply and reset controls', () => {
  const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.match(ui, /data-testid="immogr-filter-settings"/);
  assert.match(ui, /data-testid="immogr-locality-picker"/);
  assert.match(ui, /data-testid="immogr-locality-checkbox"/);
  assert.match(ui, /localityDraft\.length\?localityDraft:LOCALITIES/);
  assert.match(ui, /selectedLocalities\.includes/);
  assert.doesNotMatch(ui, /data-testid="immogr-locality-dropdown"/);
  assert.match(ui, /data-testid="immogr-save-html"/);
  assert.match(ui, />Settings<\/button>/);
  assert.match(ui, /!owner&&<div role="group" aria-label="Period"/);
  assert.match(ui, /\{owner&&<TopBar /);
  assert.match(ui, /owner&&<button type="button" data-testid="immogr-candidates-catalog"/);
  assert.match(ui, />Save<\/button>/);
  assert.doesNotMatch(ui, /[\u0400-\u04FF]/);
  assert.match(ui, /background:'#14283e',color:'#eef4ff',fontWeight:700/);
  assert.match(ui, /saveCurrentViewAsHtml/);
  assert.match(ui, /position:'sticky',top:'var\(--top-bar-height, 0px\)'/); // stays below the shared top bar
  assert.match(ui, /<TopBar currentLabel="ImmoGR"/);
  assert.match(ui, /text\/html;charset=utf-8/);
  assert.match(ui, /getComputedStyle\(node\)/);
  assert.match(ui, /data-testid="immogr-filter-dialog"/);
  for (const label of ['Filter settings','Number of rooms','Minimum number of rooms','Price (CHF)','Area (m²)','Locality index','No minimum','No maximum']) assert.ok(ui.includes(label),label);
  assert.doesNotMatch(ui,/[\u0400-\u04FF]/);
  assert.match(ui, /data-testid="immogr-filter-min-rooms"/);
  assert.match(ui, /data-testid="immogr-filter-max-rooms"/);
  assert.match(ui, /step="0\.5"/);
  assert.match(ui, /data-testid="immogr-filter-apply"/);
  assert.match(ui, />Apply filters<\/button>/);
  assert.match(ui, />Reset filters<\/button>/);
  assert.match(ui, /filterPropertyCards\(cards,activeFilters\)/);
  assert.match(ui, /for\(const card of allFilteredCards\)/);
  assert.doesNotMatch(ui, /Select a locality to start a new search/);
});

test('cards can be limited to those first seen within a period', () => {
  const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
  const dated = [
    { id: 'today', title: 'T', discoveredAt: ago(0.2) },
    { id: 'month', title: 'M', evidence: [{ retrievedAt: ago(20) }, { retrievedAt: ago(1) }] },
    { id: 'old', title: 'O', updatedAt: ago(400) },
  ];
  assert.deepEqual(filterPropertyCards(dated, { addedWithinDays: 1 }).map(card => card.id), ['today']);
  assert.deepEqual(filterPropertyCards(dated, { addedWithinDays: 31 }).map(card => card.id), ['today', 'month']);
  assert.equal(filterPropertyCards(dated, {}).length, 3);
});

test('ImmoGR warns when the registry copy was read more than a day ago', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  assert.equal(registryStaleSince('2026-12-20T06:30:57.078Z', now), '2026-12-20T06:30:57.078Z');
  assert.equal(registryStaleSince('2026-12-24T12:00:00Z', now), null, 'exactly one day is not yet old');
  assert.equal(registryStaleSince('2026-12-25T11:00:00Z', now), null);
  assert.equal(registryStaleSince(null, now), null);
});

test('“Next 20” takes the next untried banners and never loads two alike together', async () => {
  const { pickBatch, batchKey } = await import('../src/immogr/ManualCapture.tsx');
  const shown = Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, url: 'https://example.ch/detail/' + (4000000 + i) }));
  assert.deepEqual(pickBatch(shown, new Set(['c0'])).map((item) => item.id), shown.slice(1, 21).map((item) => item.id));
  assert.equal(pickBatch([shown[1], shown[1]], new Set()).length, 1);
  assert.equal(pickBatch([shown[1], { id: 'twin', url: shown[1].url }], new Set()).length, 1);
  assert.equal(batchKey('https://www.fhgr.ch/wohnung/?apartmentUid=963&cHash=a'), batchKey('https://fhgr.ch/wohnung?apartmentUid=964&cHash=b'));
  assert.notEqual(batchKey(shown[1].url), batchKey(shown[2].url));
});

test('a “404” page marks the listing as gone and saves nothing from its footer', async () => {
  const { fieldsFromPage } = await import('../cloudflare/worker/immogr-fields.js');
  const read = fieldsFromPage({ url: 'https://example.ch/wohnung/963', title: '404 - Seite nicht gefunden', text: 'Die Seite gibt es nicht. Pulvermühlestrasse 57, 7000 Chur, info@example.ch' });
  assert.deepEqual(read, { fields: { contacts: [] }, removed: true });
});

test('a saved page that is gone, for sale or priced by the week says so', async () => {
  const { fieldsFromPage } = await import('../cloudflare/worker/immogr-fields.js');
  const read = (url, text) => fieldsFromPage({ url, text });
  assert.equal(read('https://flatfox.ch/en/flat/x/86647207/', 'Rent a flat in Chur - CHF 2’160 per month\nUnfortunately, this listing is currently not available.').removed, true);
  assert.equal(read('https://www.immoscout24.ch/mieten/4003566044', 'Ups, Sie sind hier wohl an der falschen Adresse\nDiese Web-Adresse führt zu keiner Seite.').removed, true);
  assert.equal(read('https://flatfox.ch/de/wohnung/x/86261599/', '1 Zimmer-Wohnung in Chur mieten\nDieses Objekt ist leider gerade nicht verfügbar.').removed, true);
  const sale = read('https://immomax.ch/de/listing/whg-1', '4.5 Zimmer Wohnung in Trimmis\nCHF 970’000.– Kaufpreis CHF 7’638.– pro m²');
  assert.equal(sale.sale, true);
  assert.equal(sale.fields.askingRentCHF, undefined);
  assert.equal(read('https://flatfox.ch/en/flat/y/86542396/', 'Buy a 5 ½ rooms single house in Flims').sale, true);
  const week = read('https://www.tutti.ch/de/vi/74435636', "Ferienwohnung in Falera\n1'600.- pro Woche Immobilien 4410, Liestal");
  assert.deepEqual([week.fields.askingRentCHF, week.fields.askingRentPeriod, week.sale], [1600, 'week', undefined]);
  assert.equal(read('https://www.tutti.ch/de/vi/1', 'Wohnung\nMiete CHF 1500 pro Monat').sale, undefined);
});

test('an accommodation result page, a copied brochure and the 2022 Landquart list ask for no capture', async () => {
  const { listingType } = await import('../cloudflare/worker/immogr-fields.js');
  const { captureAddress } = await import('../src/immogr/ManualCapture.tsx');
  assert.equal(listingType({ title: 'The Alpina Mountain Resort', url: 'https://shop.churtourismus.ch/Tschiertschen/ukv/result/?page=2' }), 'not_listing');
  assert.equal(listingType({ title: 'The Alpina Mountain Resort', url: 'https://shop.churtourismus.ch/Tschiertschen/ukv/ukv_result_order/2desc' }), 'not_listing');
  assert.equal(captureAddress(['https://expydoc.com/doc/5573966/unterkunftsbrosch%C3%BCre']), '');
  assert.equal(captureAddress(['https://www.immoyou.ch/mieten-gemeinde-landquart']), '');
});

test('the filters that are on are named above the cards, and leaving the dialog applies them', () => {
  assert.deepEqual(describeFilters({ addedWithinDays: 7 }), []);
  assert.deepEqual(describeFilters({ minRooms: 3, maxPrice: 2500, minArea: null }), ['rooms from 3', 'price CHF to 2500']);
  assert.deepEqual(describeFilters({ minArea: 50, maxArea: 90, needsUpdateOnly: true }), ['area m² from 50 to 90', 'only cards that need updating']);
  const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.match(ui, /data-testid="immogr-active-filters"/);
  assert.match(ui, /<form onSubmit=\{event=>\{event\.preventDefault\(\);applyDraft\(\);\}\}/);
  assert.match(ui, /aria-label="Close filters" onClick=\{applyDraft\}/);
});

test('amounts in francs are written one way, dates and areas stay', () => {
  for (const [from, to] of [
    ['2160 CHF (month)', "CHF 2'160 (month)"], // D-IMMOGR-072: currency first
    ['CHF 2,600 / month (CHF 2350 net)', "CHF 2'600 / month (CHF 2'350 net)"],
    ["CHF 1’830 / month", "CHF 1'830 / month"], ['CHF 500–1200 / week', "CHF 500–1'200 / week"],
    ['CHF 975; from 01.01.2027, 1200 m²', 'CHF 975; from 01.01.2027, 1200 m²'], ['Not recorded', 'Not recorded'],
  ]) assert.equal(formatPriceText(from), to);
  assert.equal(toPropertyDisplayModel({ id: 'x', askingRentCHF: 2160, askingRentPeriod: 'month' }).price, "CHF 2'160 / month (requires confirmation)");
  const written = ['2500', "2'500", '2’500', '2,500', '2 500'].map((amount, i) => ({ id: String(i), priceText: 'CHF ' + amount }));
  assert.equal(filterPropertyCards(written, { minPrice: 2500, maxPrice: 2500 }).length, written.length);
});

test('a price line reads in English with the currency first', () => {
  const price = (priceText) => toPropertyDisplayModel({ title: 't', locality: 'Chur', priceText }).price;
  assert.equal(price('2370 CHF / месяц (цена требует подтверждения)'), "CHF 2'370 / month (requires confirmation)");
  assert.equal(price('CHF 2150 / Monat brutto (CHF 1900 netto + CHF 250 Nebenkosten); sofort verfügbar'), "CHF 2'150 / month gross (CHF 1'900 net + CHF 250 ancillary costs); available immediately");
  assert.equal(price('ab CHF 180 / Nacht je nach Saison und Personenzahl; Endreinigung CHF 150'), 'from CHF 180 / night depending on season and number of guests; final cleaning CHF 150');
  assert.equal(price('Preis auf Anfrage'), 'Price on request');
});

test('a queue of saved pages is read once, at its end (D-IMMOGR-074)', async () => {
  const { queueEnded } = await import('../src/immogr/ManualCapture.tsx');
  assert.equal(queueEnded(0, 4000), true);
  assert.equal(queueEnded(3, 4000), false);
  assert.equal(queueEnded(3, 10_000), true);
});

test('other sources fill a card only when they name the same object (D-IMMOGR-075)', async () => {
  const { identityOf, readFound } = await import('../cloudflare/worker/immogr-find.js');
  const { applyCaptures } = await import('../cloudflare/worker/immogr-fields.js');
  const card = { id: 'a', address: 'Voa Sartons 5, 7077 Valbella', rooms: 2.5, contacts: [], priceText: 'Not recorded' };
  const house = identityOf(card, 'Valbella');
  assert.equal(house.kind, 'address');
  const page = (url, text) => ({ url, title: 'Chesa Crest', snippet: text });
  const other = page('https://agency.example/a', 'Voa Sartons 50, 7077 Valbella. 2.5 Zimmer, Miete CHF 1500. Telefon 081 111 11 11');
  const book = page('https://tel.search.ch/valbella', 'Voa Sartons 5, 7077 Valbella. Telefon 081 222 22 22');
  assert.deepEqual(readFound(card, house, [other, book]).sources, []);
  const bigger = page('https://agency.example/b', 'Voa Sartons 5, 7077 Valbella. 4.5 Zimmer, Miete CHF 2900. Telefon 081 333 33 33');
  const read = readFound(card, house, [bigger]);
  assert.equal(read.fields.askingRentCHF, undefined);
  assert.equal(read.fields.contacts[0].value, '081 333 33 33');
  const same = page('https://agency.example/c', 'Voa Sartons 5, 7077 Valbella. 2.5 Zimmer, Miete CHF 1500.');
  const found = readFound(card, house, [bigger, same]);
  const filled = applyCaptures(card, [{ card_id: 'a', url: found.sources[0], captured_at: '2026-12-26T00:00:00Z', fields_json: JSON.stringify(found) }]);
  assert.equal(filled.priceText, "CHF 1'500 / month (found on another source, requires confirmation)");
  assert.equal(filled.manualCapture, undefined);
  assert.equal(filled.foundSources.length, 2);
  // A painter's or a town office's page names the address but offers no home: its telephone is not the landlord's.
  const business = page('https://painter.example/', 'Voa Sartons 5, 7077 Valbella. Telefon 081 444 44 44');
  assert.deepEqual(readFound(card, house, [business]).sources, []);
  assert.equal(identityOf({ displayName: '7013 Domat/Ems' }, 'Domat/Ems'), null);
  const named = identityOf({ displayName: 'Tgesa La Roiva 2' }, 'Lenzerheide');
  assert.deepEqual(readFound({}, named, [{ url: 'https://x.example/d', title: 'Tgesa La Roiva 23', snippet: 'Lenzerheide, info@roiva.ch' }]).sources, []);
  assert.equal(identityOf({ title: 'Ferienwohnung' }, 'Churwalden'), null);
});

test('D-IMMOGR-076: a shrunken desktop layout on a tablet is enlarged, a normal one is left alone', async () => {
  const { automaticTextScale } = await import('../src/immogr/textSize.ts');
  assert.equal(automaticTextScale(980, 800, true), 1.25);
  assert.equal(automaticTextScale(980, 400, true), 1.5);
  assert.equal(automaticTextScale(800, 800, true), 1);
  assert.equal(automaticTextScale(1900, 1280, false), 1);
  assert.match(readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8'), /data-testid="immogr-text-size"/);
});

test('D-IMMOGR-076: every card names its locality', () => {
  assert.match(readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8'), /data-testid="immogr-locality"[^\n]*<strong>Locality:<\/strong>/);
});

test('D-IMMOGR-078: read rentals without a house number and holiday lets move, removed candidates do not', async () => {
  const { promotedRecord } = await import('../src/immogr/promotion.ts');
  const { listingType } = await import('../cloudflare/worker/immogr-fields.js');
  const card = { id: 'lead-1', localityId: 'chur', address: '7000 Chur', rooms: 2.5, askingRentCHF: 1500, listingType: 'rent', url: 'https://flatfox.ch/en/flat/7000-chur/86641604/', manualCapture: { capturedAt: '2026-12-26', url: 'https://flatfox.ch/en/flat/7000-chur/86641604/' } };
  assert.equal(promotedRecord(card).address, '7000 Chur');
  // D-IMMOGR-093: a loaded rental moves with what it says; an unloaded one waits unless Flatfox itself confirms it.
  assert.equal(promotedRecord({ ...card, rooms: null }).rooms, null);
  assert.equal(promotedRecord({ ...card, rooms: null, askingRentCHF: null, listingType: 'unclear' }), null);
  assert.equal(promotedRecord({ ...card, manualCapture: undefined }), null);
  const confirmed = { ...card, manualCapture: undefined, sourceStatus: 'page_accessible', sourceProvider: 'flatfox' };
  assert.equal(promotedRecord(confirmed).address, '7000 Chur');
  assert.equal(promotedRecord({ ...confirmed, rooms: null }), null);
  assert.equal(promotedRecord({ ...confirmed, sourceProvider: 'owner-list' }), null);
  assert.equal(promotedRecord({ ...confirmed, url: 'https://www.homegate.ch/mieten/4003624401' }), null);
  assert.equal(promotedRecord({ ...card, sourceStatus: 'owner_removed' }), null);
  const holiday = 'https://chalet.myswitzerland.com/ferienwohnung/laax/rancho-121-d7700c6fd1e34e938fbc231391234567';
  assert.equal(promotedRecord({ ...card, rooms: null, askingRentCHF: null, url: holiday, manualCapture: { capturedAt: '2026-12-26', url: holiday } }).rooms, null);
  assert.equal(listingType({ title: '2 Zimmer mieten', sourceStatus: 'owner_removed' }), 'removed');
});

test('D-IMMOGR-078: a search result page of a holiday shop is not a property', async () => {
  const { isListPage } = await import('../cloudflare/worker/immogr-fields.js');
  assert.equal(isListPage('https://shop.churtourismus.ch/Tschiertschen/ukv/search?reset=1'), true);
  assert.equal(isListPage('https://shop.churtourismus.ch/Tschiertschen/ukv/house/TDS00020012537935329'), false);
});

test('D-IMMOGR-079: the building register fills only empty fields and only from the one flat that fits', async () => {
  const { fillRegistryFromRegister } = await import('../src/immogr/registerFill.ts');
  const unit = (rooms, areaM2, floorCode = '3101') => ({ recordType: 'gwr_dwelling', localityId: 'chur', address: { street: 'Gartenstr.', houseNumber: '7', postcode: '7000' }, building: { yearOfConstruction: '1970-01' }, dwelling: { rooms: String(rooms), areaM2: String(areaM2), floorCode, dwellingStatus: '3004' } });
  const card = { propertyId: 'a', localityId: 'chur', address: 'Gartenstrasse 7, 7000 Chur', rooms: 4.5, areaSqm: null };
  const one = fillRegistryFromRegister([card], [unit(4, 96), unit(2, 50)]).rows[0];
  assert.deepEqual([one.rooms, one.areaSqm, one.dwellingFloorText, one.buildingYear], [4.5, 96, 'floor 1', 1970]);
  assert.equal(one.fieldEvidence.areaSqm.reviewStatus, 'requires_confirmation');
  const several = fillRegistryFromRegister([card], [unit(4, 88), unit(4, 115), unit(2, 50)]).rows[0];
  assert.equal(several.areaSqm, null);
  assert.equal(several.registerSummary, 'fitting: 2 flats, 4 rooms, 88–115 m²');
  const unknown = fillRegistryFromRegister([{ ...card, rooms: null }], [unit(1, 27), unit(2, 52)]).rows[0];
  assert.deepEqual([unknown.rooms, unknown.registerSummary], [null, 'building: 2 flats, 1–2 rooms, 27–52 m²']);
  assert.equal(fillRegistryFromRegister([one], [unit(4, 96), unit(2, 50)]).changed, 0);
  assert.equal(fillRegistryFromRegister([{ ...card, address: '7000 Chur' }], [unit(4, 96)]).changed, 0);
});

test('D-IMMOGR-080: a find with no street and not both rooms and rent is only a link to open', async () => {
  const { isBare } = await import('../src/immogr/candidates.ts');
  assert.equal(isBare({ address: '7000 Chur', rooms: 3.5 }), true);
  assert.equal(isBare({ address: '', askingRentCHF: 1500 }), true);
  assert.equal(isBare({ address: 'Gartenstrasse 7, 7000 Chur' }), false);
  assert.equal(isBare({ address: 'Via Nova, 7031 Laax' }), false);
  assert.equal(isBare({ rooms: 3.5, priceText: "CHF 1'500 / month" }), false);
  assert.equal(isBare({ address: '7000 Chur', manualCapture: { capturedAt: '2026-12-26' } }), false);
});

test('D-IMMOGR-081: a floor is read where a line names it, not from another listing', async () => {
  const { fieldsFromPage } = await import('../cloudflare/worker/immogr-fields.js');
  const read = (text) => fieldsFromPage({ url: 'https://flatfox.ch/de/wohnung/x/1/', title: '3.5 Zimmer', text }).fields.dwellingFloorText;
  assert.equal(read('Wohnfläche 92 m2\nStockwerk Dachgeschoss\nEtagen im Haus 3'), 'Dachgeschoss');
  assert.equal(read('Etage\n3. OG\nBaujahr 1900'), '3. OG');
  assert.equal(read('CHF 1280 · 2.5 Zi. · 41 m² · 2. OG 7015 Tamins'), undefined);
  assert.equal(read('Etagen im Haus 3'), undefined);
});

test('D-IMMOGR-082: the Owner tools are shown only on the Owner screen', async () => {
  const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.ok(ui.includes('{owner&&<NextBatch'));
  assert.ok(ui.includes('{owner&&<HelperSetup/>}'));
  assert.ok(ui.includes('dataset.immogrHelper'));
});

test('the exported HTML copy carries the app filters and the values they read', async () => {
  const { renderPropertyCardsHtml } = await import('../src/immogr/property-display-model.ts');
  const html = renderPropertyCardsHtml([{ id: 'a', title: 'Flat', locality: 'Chur', rooms: 3.5, askingRentCHF: 2100, areaSqm: 80, updatedAt: '2026-12-01' }], [{ id: 'chur', name: 'Chur' }]);
  assert.match(html, /id="property-a" data-rooms="3.5" data-price="2100" data-area="80" data-added="\d+"/);
  for (const name of ['min-rooms', 'max-price', 'min-area', 'added', 'locality']) assert.ok(html.includes('name="' + name + '"'), name);
  new Function(html.split('<script>')[1].split('</script>')[0]);
});

test('a card is dated by its advertisement, not by a page that only supplied a contact', async () => {
  const { cardAddedAt } = await import('../src/immogr/property-display-model.ts');
  const card = { evidence: [{ retrievedAt: '2026-12-26T16:00:00Z' }, { retrievedAt: '2026-12-02T16:00:00Z', identityEligible: false }] };
  assert.equal(cardAddedAt(card), Date.parse('2026-12-26T16:00:00Z'));
  assert.equal(cardAddedAt({ ...card, discoveredAt: '2026-12-26T15:00:00Z' }), Date.parse('2026-12-26T15:00:00Z'));
});

test('cards are dated and sorted by the day the agent found them, never by the source publication date', async () => {
  const { byFoundDate, cardAddedAt, foundDateText, renderPropertyCardsHtml } = await import('../src/immogr/property-display-model.ts');
  const old = { id: 'old', title: 'A', locality: 'Chur', discoveredAt: '2026-12-01T10:00:00Z', publishedAt: '2026-12-26T00:00:00Z' };
  const fresh = { id: 'new', title: 'B', locality: 'Chur', discoveredAt: '2026-12-26T23:30:00Z', evidence: [{ retrievedAt: '2026-11-01T00:00:00Z' }] };
  assert.equal(cardAddedAt(fresh), Date.parse(fresh.discoveredAt));
  assert.deepEqual([old, fresh].sort(byFoundDate).map(card => card.id), ['new', 'old']);
  assert.equal(foundDateText(fresh), '2026-12-27');
  const html = renderPropertyCardsHtml([old, fresh], [{ id: 'chur', name: 'Chur' }]);
  assert.ok(html.indexOf('id="property-new"') < html.indexOf('id="property-old"'));
  assert.ok(html.includes('Found by agent:</strong> 2026-12-27'));
});

test('the screen lists only localities that have cards to show', () => {
  const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.ok(ui.includes('.filter(section=>section.cards.length>0)'));
  assert.ok(ui.includes('SORTED_LOCALITIES.filter(([id])=>localityCounts.get(id))'));
  assert.ok(ui.includes('SORTED_LOCALITIES.filter(([id])=>candidateCounts.get(id))'));
});

test('period buttons sit under the index and the registry opens with the last 24 hours', async () => {
  const { renderPropertyCardsHtml } = await import('../src/immogr/property-display-model.ts');
  const ui = readFileSync(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
  assert.ok(ui.includes('const DEFAULT_PERIOD_DAYS=1;'));
  assert.ok(ui.indexOf('data-testid="immogr-locality-toc"') < ui.indexOf('data-testid="immogr-period-buttons"'));
  const html = renderPropertyCardsHtml([], [{ id: 'chur', name: 'Chur' }]);
  for (const days of ['', '31', '7', '1']) assert.ok(html.includes('data-days="' + days + '"'), days);
  assert.ok(html.indexOf('class="toc"') < html.indexOf('id="periods"'));
  new Function(html.split('<script>')[1].split('</script>')[0]);
});

test('registry tidy drops phone-book neighbours, repeats and debris, and applies corrections that stay', async () => {
  const { tidyRegistry, tidyDescription, contactKey } = await import('../server/immogr/registry-tidy.ts');
  const { monthlyRent } = await import('../src/immogr/property-display-model.ts');
  const phone = (value, url, extra = {}) => ({ type: 'phone', value, source: { url }, ...extra });
  const rows = [
    { propertyId: 'a', address: 'Dorfstrasse 34, 7402 Bonaduz', aliases: ['4.5 Zimmer — Sculmserstrasse 14, 7402 Bonaduz'], evidence: [],
      contacts: [phone('+41 81 250 70 30', 'https://www.local.ch/de/d/chur/7000/some-resident'), phone('081 533 05 05', 'https://cmimmo.ch/'), phone('+41 81 533 05 05', 'https://cmimmo.ch/impressum'),
        phone('+41 81 111 11 11', 'https://pizzeria.example/'), phone('+41 44 000 00 00', 'https://search.ch/tel/x', { contactPerson: 'Muster Immobilien AG' })] },
    { propertyId: 'b', address: 'Dorfstrasse 34, 7402 Bonaduz', rooms: 1.5, priceText: "1'140 CHF / месяц", evidence: [{ url: 'u', quote: 'q' }], contacts: [] }
  ];
  const fixes = [{ propertyId: 'a', reason: 'shop', removeContacts: ['+41 81 111 11 11'] }, { propertyId: 'b', reason: 'duplicate', mergeInto: 'a' }];
  const { rows: out, merged } = tidyRegistry(rows, fixes);
  assert.deepEqual(out.map(row => row.propertyId), ['a']);
  assert.deepEqual(merged.map(item => item.card.propertyId), ['b']);
  assert.deepEqual(out[0].contacts.map(item => contactKey('phone', item.value)), ['0815330505', '0440000000']);
  assert.deepEqual(out[0].aliases, []);
  assert.equal(out[0].rooms, 1.5);
  assert.equal(out[0].priceText, "1'140 CHF / month");
  assert.deepEqual(tidyRegistry(out, fixes).rows, out);
  assert.equal(tidyDescription('Historical accommodation catalogue candidate; exact unit identity, address and rental period require review.'), null);
  assert.equal(tidyDescription('## Flat\n**Bright** rooms'), 'Flat Bright rooms');
  assert.equal(monthlyRent({ priceText: 'Summer: CHF 180/day or CHF 1,260/week' }), null);
  assert.equal(monthlyRent({ priceText: 'CHF 1\'140 / month' }), 1140);
});

test('floor is read only when the advertisement names exactly one, and a card without a house keeps its only page', async () => {
  const { floorFromText } = await import('../server/immogr/registry-tidy.ts');
  const { toPropertyDisplayModel } = await import('../src/immogr/property-display-model.ts');
  assert.equal(floorFromText('Wohnung im 2. OG mit Lift'), 'floor 2');
  assert.equal(floorFromText('Maisonette im 4. und 5. Obergeschoss'), null);
  assert.equal(floorFromText('on the 1st floor, storage on the ground floor'), null);
  const url = 'https://www.homegate.ch/mieten/4003708448';
  assert.equal(toPropertyDisplayModel({ address: null, evidence: [{ url, quote: 'Altstadtflair' }] }).propertyUrl, url);
});

test('import placeholders are not shown as quotes and trailing page marks leave the description', async () => {
  const { quoteText } = await import('../src/immogr/property-display-model.ts');
  const { tidyDescription } = await import('../server/immogr/registry-tidy.ts');
  assert.equal(quoteText('3 Zimmer · 65 m² · Historical accommodation catalogue candidate; exact unit identity, address and rental period require review.'), '3 Zimmer · 65 m²');
  assert.equal(tidyDescription('Adresse Heroldstrasse 25, 7000 Chur ###'), 'Adresse Heroldstrasse 25, 7000 Chur');
});

test('saved list pages fill empty card fields only from an unambiguous entry at the same house (D-IMMOGR-092)', async () => {
  const { fillRegistryFromArchive } = await import('../src/immogr/archiveFill.ts');
  const doc = { localityId: 'demo', url: 'https://portal.example/list', publisher: 'portal.example', retrievedAt: '2026-12-03T00:00:00Z',
    extractedText: ['1 Dez. 2026', 'Agency AG', '2.5 Zimmer \u2022 60 m\u00b2 \u2022 Wohnung', 'Teststrasse 14, 7000 Demo', 'Bright', 'CHF\u00a01&#x27;200', '-',
      '3.5 Zimmer \u2022 Wohnung', 'Teststrasse 3, 7000 Demo', 'Quiet', 'CHF 1\u2019700'].join('\n') };
  const card = (propertyId, address, rooms, areaSqm, extra = {}) => ({ propertyId, localityId: 'demo', address, rooms, areaSqm, priceText: 'Not recorded', ...extra });
  const rows = [card('a', 'Teststrasse 14, 7000 Demo', 2.5, null), card('b', 'Teststrasse 14, 7000 Demo', 4.5, null),
    card('c', 'Teststrasse 3, 7000 Demo', 3.5, 104), card('d', 'Teststrasse 3, 7000 Demo', 3.5, 198)];
  const result = fillRegistryFromArchive(rows, [doc]);
  assert.equal(result.changed, 1);
  assert.equal(result.rows[0].priceText, "CHF 1'200 / month (requires confirmation)");
  assert.equal(result.rows[0].areaSqm, 60);
  assert.equal(result.rows[0].fieldEvidence.askingRentCHF.reviewStatus, 'requires_confirmation');
  // Two flats that the offer cannot tell apart stay empty; so does a card a check has cleared on purpose.
  assert.equal(result.rows[2].priceText, 'Not recorded');
  assert.equal(fillRegistryFromArchive(rows, [doc], new Set(['a'])).changed, 0);
});

test('D-IMMOGR-093: a session decision merges, adds or drops a waiting candidate, and nothing waits twice', async () => {
  const { promoteCandidates, matchRegistry, registryIndex, waitingReason } = await import('../src/immogr/promotion.ts');
  const card = (id, extra) => ({ id, localityId: 'chur', address: 'Gartenstrasse 7, 7000 Chur', rooms: 2.5, askingRentCHF: 1500, listingType: 'rent', url: `https://flatfox.ch/en/flat/x/${id.slice(-6)}/`, manualCapture: { capturedAt: '2026-12-30' }, ...extra });
  const row = { propertyId: 'r', localityId: 'chur', address: 'Gartenstrasse 7, 7000 Chur', rooms: 2.5, areaSqm: null, evidence: [] };
  const same = card('lead-300001', { areaSqm: 50 });
  assert.equal(waitingReason(same, matchRegistry(same, registryIndex([row]))), 'possible duplicate');
  const merged = promoteCandidates([same], [structuredClone(row)], [], [{ candidateId: 'lead-300001', action: 'merge', into: 'r' }]);
  assert.deepEqual([merged.rows.length, merged.rows[0].areaSqm, merged.filled], [1, 50, 1]);
  assert.equal(matchRegistry(same, registryIndex(merged.rows)).same, 'r');
  assert.equal(promoteCandidates([same], [structuredClone(row)], [], [{ candidateId: 'lead-300001', action: 'new' }]).added, 1);
  assert.equal(promoteCandidates([card('lead-300002', { address: '7000 Chur' })], [], [], [{ candidateId: 'lead-300002', action: 'discard' }]).added, 0);
  const outside = card('lead-300003', { address: 'Dorfstrasse 78, 7416 Almens', localityId: '' });
  assert.equal(waitingReason(outside, {}), 'place outside the list');
  assert.equal(promoteCandidates([outside], [], [], [{ candidateId: 'lead-300003', action: 'new', localityId: 'domleschg' }]).rows[0].localityId, 'domleschg');
});
