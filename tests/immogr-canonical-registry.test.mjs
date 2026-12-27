import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichCanonicalRegistry, valuationAlreadyApplied } from '../scripts/immogr-integrate-valuation-candidate.mjs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildCanonicalRegistryFromCheckout, canonicalizeResidentialProperties, canonicalizeResidentialPropertyCandidates, preserveAllPropertyCards, isAggregateCatalogueRecord, isBuildingLevelCandidate, hasNoCriticalPropertyFields, legacyCardsToResidentialProperties, propertyCardsArchiveMarkdownToResidentialProperties } from '../server/immogr/canonical-registry.ts';
import { PROPERTY_CARD_DISPLAY_LIMITS, compactPropertyCharacteristics, googleMapsUrlFromSwissGrid, renderPropertyCardMarkdown, renderPropertyCardsHtml, swissGridToWgs84, toPropertyDisplayModel } from '../src/immogr/property-display-model.ts';
import { promoteCandidates, registryIndex, matchRegistry } from '../src/immogr/promotion.ts';
import { IMMOGR_LOCALITIES } from '../server/immogr/localities.ts';

const property = (id, overrides = {}) => ({
  propertyId:id, localityId:'igis', displayName:'4.5 Zimmer Wohnung Stationsstrasse 12',
  unitType:'apartment', address:'Stationsstrasse 12, 7206 Igis', rooms:4.5, areaSqm:95,
  evidence:[{sourceId:id,url:`https://example.test/listing/${id}`,quote:'4.5 Zimmer 95 m²'}],
  contacts:[{type:'email',value:`${id}@agency.test`,role:'agency'}], roles:[], aliases:[],
  ...overrides
});

test('public canonicalizer never filters, suppresses or merges distinct saved cards',()=>{
 const rows=canonicalizeResidentialProperties([
  property('public-aggregate',{aliases:Array.from({length:15},(_,i)=>'alias '+i)}),
  property('public-hotel',{buildingContext:{class:'Hotelgebäude'}}),
  property('public-building',{reviewFlags:['multi_unit_building_level_candidate']}),
  property('public-second',{displayName:'Same address but a different unit'})
 ]);
 assert.deepEqual(new Set(rows.map(row=>row.propertyId)),new Set(['public-aggregate','public-hotel','public-building','public-second']));
 assert.equal(rows.length,4);
});
test('absolute card-preservation writer never filters or merges different saved property IDs',()=>{
 const aggregate=property('saved-aggregate',{aliases:Array.from({length:15},(_,i)=>'alias '+i)});
 const hotel=property('saved-hotel',{localityId:'laax',displayName:'Hotelzimmer 4',buildingContext:{class:'Hotelgebäude'}});
 const building=property('saved-building',{displayName:'Mehrfamilienhaus Austrasse 1A/1B',reviewFlags:['multi_unit_building_level_candidate']});
 const incomplete=property('saved-incomplete',{localityId:null,displayName:'',evidence:undefined,contacts:[{type:'email',value:'old@example.test'}]});
 const sameAddressDifferentIds=property('saved-second-unit',{displayName:'Another apartment',rooms:2.5,areaSqm:50});
 const rows=preserveAllPropertyCards([aggregate,hotel,building,incomplete,sameAddressDifferentIds]);
 assert.deepEqual(new Set(rows.map(row=>row.propertyId)),new Set(['saved-aggregate','saved-hotel','saved-building','saved-incomplete','saved-second-unit']));
 assert.equal(rows.length,5);
 assert.ok(rows.find(row=>row.propertyId==='saved-incomplete').contacts.some(contact=>contact.value==='old@example.test'));
});
test('preservation writer unions evidence for the same ID but does not collapse separate IDs',()=>{
 const rows=preserveAllPropertyCards([
  property('same-id',{evidence:[{sourceId:'old',quote:'old evidence'}]}),
  property('same-id',{evidence:[{sourceId:'new',quote:'new evidence'}],contacts:[{type:'phone',value:'+41000000000'}]}),
  property('different-id',{displayName:'Same address, different unit ID'})
 ]);
 assert.equal(rows.length,2);
 assert.deepEqual(rows.find(row=>row.propertyId==='same-id').evidence.map(item=>item.sourceId),['old','new']);
 assert.equal(rows.find(row=>row.propertyId==='same-id').contacts.some(item=>item.value==='+41000000000'),true);
});
test('merges same residential unit and retains all distinct evidence and contacts',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('one',{displayName:'4.5 Zimmer Wohnung TOP A301 Stationsstrasse 12'}),
  property('two',{displayName:'Loft TOP A301 mieten Stationsstrasse 12',evidence:[{sourceId:'two',url:'https://another.test/flat',quote:'4.5 Zimmer 95 m²'}]})
 ]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].evidence.length,2);
 assert.equal(rows[0].contacts.length,2);
 assert.equal(rows[0].aliases.includes('Loft TOP A301 mieten Stationsstrasse 12'),true);
});

test('aggregate catalogue rows with twelve or more unrelated aliases are excluded even without contact rows',()=>{
 const aggregate=property('aggregate-alias-only',{aliases:Array.from({length:12},(_,i)=>'Unrelated property '+i)});
 assert.equal(isAggregateCatalogueRecord(aggregate),true);
 assert.equal(canonicalizeResidentialPropertyCandidates([aggregate]).length,0);
});

test('whole-building candidates are excluded, but title-only residential leads remain for research',()=>{
 const building=property('building-level',{displayName:'Mehrfamilienhaus — Austrasse 1A/1B',reviewFlags:['multi_unit_building_level_candidate']});
 const empty=property('title-only',{address:null,rooms:null,priceText:'Not recorded',areaSqm:null});
 assert.equal(isBuildingLevelCandidate(building),true);
 assert.equal(hasNoCriticalPropertyFields(empty),true);
 assert.deepEqual(canonicalizeResidentialPropertyCandidates([building,empty]).map(x=>x.propertyId),['title-only']);
});

test('Russian review metadata is normalized and GWR default year 1900 is not asserted as verified',()=>{
 const grammar=canonicalizeResidentialPropertyCandidates([property('grammar',{reviewStatusRaw:'needs_review · требует подтверждение',reviewFlags:['требует подтверждение']})])[0];
 assert.equal(grammar.reviewStatusRaw,'needs_review · требует подтверждения');
 assert.ok(grammar.reviewFlags.includes('требует подтверждения'));
 const tircal=canonicalizeResidentialPropertyCandidates([property('backup-c2c19ae778135bba78',{displayName:'4.5 Zimmer — Penthouse Tircal 1, 7013 Domat/Ems',address:'Tircal 1, 7013 Domat/Ems',buildingYear:'1900',buildingContext:{year:'1900'}})])[0];
 assert.equal(tircal.buildingYear,null);
 assert.equal(tircal.buildingContext.year,null);
 assert.ok(tircal.reviewFlags.includes('gwr_year_1900_default_not_verified'));
});

test('shared brochure URLs are provenance, not proof of one dwelling identity',()=>{
 const brochure='https://expydoc.com/doc/5573966/unterkunftsbroschüre';
 const rows=canonicalizeResidentialPropertyCandidates([
  property('brochure-a',{address:null,displayName:'Aegerta',rooms:3,areaSqm:75,evidence:[{sourceId:'brochure',url:brochure,identityEligible:true,quote:'Aegerta'}]}),
  property('brochure-b',{address:null,displayName:'Sunnegga',rooms:4,areaSqm:100,evidence:[{sourceId:'brochure',url:brochure,identityEligible:true,quote:'Sunnegga'}]})
 ]);
 assert.equal(rows.length,2);
});

test('a shared detail URL cannot merge dwellings with conflicting full addresses',()=>{
 const detailUrl='https://shop.churtourismus.ch/Tschiertschen/ukv/house/TDS00020012339506280';
 const rows=canonicalizeResidentialPropertyCandidates([
  property('bazar',{localityId:'tschiertschen',displayName:'Ferienwohnung Bazar',address:'Bächli 34, 7064 Tschiertschen',rooms:4.5,areaSqm:77,evidence:[{url:detailUrl}]}),
  property('aegerta',{localityId:'tschiertschen',displayName:'Aegerta Alte Schreinerei',address:'Aegerta 17, 7064 Tschiertschen',rooms:4.5,areaSqm:77,evidence:[{url:detailUrl}]})
 ]);
 assert.equal(rows.length,2);
});

test('aggregate catalogue records are excluded from runtime cards',()=>{
 const aggregate=property('aggregate',{
  displayName:'Haus Sunnegga 2x STANDARD-WOHNUNG Zufriedenstellende Infrastruktur Zweckmässige Ausstattung',
  aliases:Array.from({length:58},(_,i)=>'Property '+i),
  roles:Array.from({length:45},(_,i)=>({name:'Party '+i,role:'historic_contact'})),
  contacts:Array.from({length:41},(_,i)=>({type:'phone',value:'+41 00 000 00 '+String(i).padStart(2,'0')}))
 });
 assert.equal(isAggregateCatalogueRecord(aggregate),true);
 const rows=canonicalizeResidentialPropertyCandidates([aggregate,property('valid')]);
 assert.deepEqual(rows.map(row=>row.propertyId),['valid']);
});

test('canonical builder preserves aggregate source records outside the runtime property registry',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'immogr-aggregate-exclusion-'));
 try {
  await mkdir(path.join(root,'data/immogr/registry'),{recursive:true});
  await mkdir(path.join(root,'data/immogr/archive/igis'),{recursive:true});
  const aggregate=property('aggregate-catalogue',{
   displayName:'Haus Sunnegga 2x STANDARD-WOHNUNG Zufriedenstellende Infrastruktur',
   aliases:Array.from({length:20},(_,i)=>'Unit '+i),
   roles:Array.from({length:14},(_,i)=>({name:'Party '+i,role:'historic_contact'})),
   contacts:Array.from({length:14},(_,i)=>({type:'phone',value:'+41 00 000 00 '+String(i).padStart(2,'0')}))
  });
  await writeFile(path.join(root,'data/immogr/registry/properties.jsonl'),JSON.stringify(aggregate)+'\n');
  const summary=await buildCanonicalRegistryFromCheckout(root);
  const runtime=await readFile(path.join(root,'data/immogr/registry/properties.jsonl'),'utf8');
  const excluded=await readFile(path.join(root,'data/immogr/registry/excluded-properties.jsonl'),'utf8');
  const runtimeRows=runtime.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
   assert.deepEqual(runtimeRows.map(row=>row.propertyId),['aggregate-catalogue']);
  assert.equal(summary.excludedAggregateCatalogueRecords,1);
   assert.match(runtime,/aggregate-catalogue/);
  assert.match(excluded,/Aggregate catalogue extraction combined multiple independent properties/);
 } finally { await rm(root,{recursive:true,force:true}); }
});

test('compact display budgets keep oversized cards readable without mutating source data',()=>{
 const card={
  id:'large-card',title:'Haus Sunnegga 2x STANDARD-WOHNUNG Zufriedenstellende Infrastruktur Zweckmässige Ausstattung mit mittlerem Komfort Funktionalität im Vordergrund Solider Gesamteindruck Superior-Kategorie',
  locality:'Tschiertschen',address:'A very long address '.repeat(15),unitType:'apartment',rooms:4,areaSqm:100,
  excerpt:'Long description '.repeat(80),
  roles:Array.from({length:12},(_,i)=>({name:'Party '+i,role:'historic contact role '.repeat(3),contactAddress:'Postal address '.repeat(8)})),
  contacts:Array.from({length:14},(_,i)=>({type:'phone',value:'+41 00 000 00 '+String(i).padStart(2,'0'),role:'historic contact '.repeat(4),directness:'unknown'})),
  rentalEpisodes:Array.from({length:8},(_,i)=>({from:String(2000+i),to:String(2001+i),format:'Seasonal rental '.repeat(10)})),
  evidence:Array.from({length:10},(_,i)=>({url:'https://example.test/source/'+i,title:'A very long source title '.repeat(10),retrievedAt:'2026-12-01'}))
 };
 const model=toPropertyDisplayModel(card);
 const markdown=renderPropertyCardMarkdown(model);
 assert.ok(model.title.length<=PROPERTY_CARD_DISPLAY_LIMITS.title);
 assert.equal(model.title,'Haus Sunnegga 2x');
 assert.equal(model.otherParties.length,12);
 assert.equal(model.contacts.length,14);
 assert.equal(model.sources.length,10);
 assert.ok(markdown.length<3600,'compact markdown should remain bounded');
 assert.match(markdown,/more \(retained in source record\)/);
 assert.equal(card.contacts.length,14,'canonical source object must remain unchanged');
});

test('unions source provenance for the same public contact across duplicate cards',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('one',{
   displayName:'4.5 Zimmer Wohnung TOP A301 Stationsstrasse 12',
   contacts:[{type:'email',value:'office@agency.test',role:'agency',directness:'listing_contact'}]
  }),
  property('two',{
   displayName:'Wohnung TOP A301 Stationsstrasse 12',
   evidence:[{sourceId:'two',url:'https://another.test/flat',quote:'TOP A301'}],
   contacts:[{type:'email',value:'office@agency.test',role:'agency',directness:'listing_contact',source:{url:'https://another.test/flat',title:'Listing'}}]
  })
 ]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].contacts.length,1);
 assert.equal(rows[0].contacts[0].sources.length,2);
 assert.ok(rows[0].contacts[0].sources.some(source=>source.url==='https://another.test/flat'));
});
test('does not merge separate apartments at the same building address',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('one'),
  property('two',{displayName:'3.5 Zimmer Wohnung Stationsstrasse 12',rooms:3.5,areaSqm:72})
 ]);
 assert.equal(rows.length,2);
});

test('does not merge dwellings on shared agency pages or building EGID when dwelling characteristics differ',()=>{
 const sharedContactPage='https://agency.example/impressum/';
 const rows=canonicalizeResidentialPropertyCandidates([
  property('a',{address:'Stationsstrasse 12, 7206 Igis',displayName:'4.5 Zimmer TOP A301',areaSqm:95,officialGwr:{identity:{EGID:'123',EGAID:'456'}},evidence:[{url:sharedContactPage}]}),
  property('b',{address:'Stationsstrasse 12, 7206 Igis',displayName:'4.5 Zimmer TOP A302',areaSqm:96,officialGwr:{identity:{EGID:'123',EGAID:'456'}},evidence:[{url:sharedContactPage}]})
 ]);
 assert.equal(rows.length,2);
});
test('does not treat a locality rental search page as one property listing',()=>{
 const searchUrl='https://realadvisor.example/de/mieten/7206-igis/wohnung';
 const rows=canonicalizeResidentialPropertyCandidates([
  property('a',{address:'Stationsstrasse 12, 7206 Igis',evidence:[{url:searchUrl}]}),
  property('b',{address:'Bahnhofstrasse 3, 7206 Igis',evidence:[{url:searchUrl}]})
 ]);
 assert.equal(rows.length,2);
});

test('does not treat a shared Chur Tourismus locality directory as a property identity',()=>{
 const directoryUrl='https://shop.churtourismus.ch/Tschiertschen/ukv';
 const rows=canonicalizeResidentialPropertyCandidates([
  property('bazar',{localityId:'tschiertschen',displayName:'Ferienwohnung Bazar',address:'Bächli 34, 7064 Tschiertschen',rooms:4.5,areaSqm:77,evidence:[{sourceId:'bazar-directory',url:directoryUrl,title:'Chur Tourismus accommodation directory'}]}),
  property('casa-irina',{localityId:'tschiertschen',displayName:'Ferienwohnung Casa Irina',address:'Aegerta 1 F, 7064 Tschiertschen',rooms:2.5,areaSqm:null,evidence:[{sourceId:'casa-directory',url:directoryUrl,title:'Chur Tourismus accommodation directory'}]})
 ]);
 assert.equal(rows.length,2);
});
test('merges same locality, normalized address, rooms and dwelling area regardless of title or price',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('a',{displayName:'4.5 Zimmer Wohnung Stationsstrasse 12',priceText:'CHF 1,850'}),
  property('b',{displayName:'Wohnung TOP B mieten',address:'Penthouse mieten Stationsstrasse 12 / 7206 IGIS',priceText:'CHF 2,100',
    evidence:[{sourceId:'second-source',url:'https://second.example/listing',quote:'4.5 rooms, 95 m²'}]})
 ]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].evidence.length,2);
 assert.equal(rows[0].aliases.includes('Wohnung TOP B mieten'),true);
});
test('does not merge same-address records when rooms or dwelling area are missing or different',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('a'),
  property('missing-area',{areaSqm:null}),
  property('different-area',{areaSqm:96}),
  property('different-rooms',{rooms:3.5})
 ]);
 assert.equal(rows.length,4);
});
test('filters non-residential objects',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('flat'),
  property('inferred',{unitType:'unknown',displayName:'Wohnung Bahnhofstrasse 2',address:'Bahnhofstrasse 2, 7206 Igis'}),
  property('lift',{displayName:'Liftzugang zum Studio',unitType:'other',address:null,rooms:null,areaSqm:392}),
  property('hotel',{displayName:'Hotelzimmer mit Balkon',unitType:'other',address:null})
 ]);
 assert.deepEqual(rows.map(x=>x.propertyId),['flat','inferred']);
 assert.equal(rows.find(x=>x.propertyId==='inferred').unitType,'apartment');
});

test('residential cards are not excluded because descriptions mention parking, garages or lifts',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('parking-description',{description:'Apartment with parking, garage and lift access.'}),
  property('hotel-title',{displayName:'Hotelzimmer mit Balkon'}),
  property('non-residential-classification',{buildingCategoryText:'Gebäude für die kollektive Unterkunft'})
 ]);
 assert.deepEqual(rows.map(x=>x.propertyId),['parking-description']);
});

test('recovers all residential cards from the private 401-card backup', async () => {
 const markdown = await readFile(new URL('../data/immogr/private-inputs/PROPERTY_CARDS_ARCHIVE_401.original.md', import.meta.url), 'utf8');
 const localityNames = new Map(IMMOGR_LOCALITIES.map(item => [item.id, item.name]));
 const result = propertyCardsArchiveMarkdownToResidentialProperties(markdown, localityNames);
 assert.equal(result.totalCards, 401);
 assert.equal(result.properties.length, 390);
 assert.equal(result.excluded.length, 11);
 assert.equal(result.excluded.filter(item => item.reason === 'non_residential_or_not_an_independent_dwelling').length, 9);
 assert.equal(result.excluded.filter(item => item.reason === 'unit_type_unidentified_preserved_in_original_backup').length, 2);
 assert.equal(new Set(result.properties.map(item => item.propertyId)).size, 390);
 assert.ok(result.properties.some(item => item.displayName === 'Montana' && item.contacts.some(contact => contact.value.includes('+41 55 243 13 55'))));
 assert.ok(result.properties.some(item => item.displayName === 'Montana' && item.contacts.some(contact => contact.value.includes('+41 71 411 74 89'))));
});

test('recovers +41 (0) and international phone formats and keeps manager contacts distinct from owners',()=>{
 const markdown = [
  '# ImmoGR property cards',
  '## Ferienwohnung Steinbachhaus',
  '- **Locality:** Tschiertschen',
  '- **Property address:** Dorfstrasse 4, 7064 Tschiertschen',
  '- **Property type:** apartment',
  '- **Characteristics:** apartment · 3.5 rooms · 75 m²',
  '- **Public contacts:** phone: +41 (0)76 380 06 58: public listing contact; phone: +49 228 48 11 11: historical public contact; ownership unverified',
  '- **Other parties:** Steinbach Verwaltung AG — property manager',
  '- **Description:** Historical residential listing.',
  '- **Sources:** [Property archive](https://example.test/steinbachhaus)'
 ].join('\n');
 const result=propertyCardsArchiveMarkdownToResidentialProperties(markdown,new Map([['tschiertschen','Tschiertschen']]));
 assert.equal(result.properties.length,1);
 const row=result.properties[0];
 assert.ok(row.contacts.some(contact=>contact.value.includes('+41 (0)76 380 06 58')));
 assert.ok(row.contacts.some(contact=>contact.value.includes('+49 228 48 11 11')));
 assert.ok(row.contacts.every(contact=>contact.role==='public_contact_role_unverified'));
 assert.ok(row.roles.some(role=>role.name==='Steinbach Verwaltung AG' && role.role==='property_manager'));
});

test('restores backup cards without collapsing separate units sharing a catalogue URL',()=>{
 const markdown = [
  '# ImmoGR property cards',
  '## 4.5 Zimmer Wohnung Dorfstrasse 1, 7206 Igis',
  '- **Locality:** Igis',
  '- **Property address:** Dorfstrasse 1, 7206 Igis',
  '- **Property type:** apartment',
  '- **Characteristics:** apartment · 4.5 rooms · 95 m²',
  '- **Public contacts:** phone: +41 81 555 12 34: historic_public_listing',
  '- **Description:** Historical residential listing.',
  '- **Sources:** [Locality rental catalogue](https://realadvisor.example/de/mieten/7206-igis/wohnung)',
  '',
  '## 3.5 Zimmer Wohnung Dorfstrasse 2, 7206 Igis',
  '- **Locality:** Igis',
  '- **Property address:** Dorfstrasse 2, 7206 Igis',
  '- **Property type:** apartment',
  '- **Characteristics:** apartment · 3.5 rooms · 70 m²',
  '- **Public contacts:** info@example.test',
  '- **Description:** Historical residential listing.',
  '- **Sources:** [Locality rental catalogue](https://realadvisor.example/de/mieten/7206-igis/wohnung)',
  '',
  '## Liftzugang zum Studio',
  '- **Locality:** Cazis',
  '- **Property address:** Not recorded',
  '- **Property type:** apartment',
  '- **Characteristics:** apartment · 392 m²',
  '',
  '## Erika',
  '- **Locality:** Tschiertschen',
  '- **Property address:** Not recorded',
  '- **Property type:** Not recorded',
  '- **Characteristics:** Not recorded'
 ].join('\n');
 const result = propertyCardsArchiveMarkdownToResidentialProperties(markdown,new Map([['igis','Igis'],['cazis','Cazis'],['tschiertschen','Tschiertschen']]));
 assert.equal(result.totalCards,4);
 assert.equal(result.properties.length,2);
 assert.equal(result.excluded.length,2);
 assert.equal(result.excluded[0].reason,'non_residential_or_not_an_independent_dwelling');
 const rows=canonicalizeResidentialPropertyCandidates(result.properties);
 assert.equal(rows.length,2);
 assert.equal(rows[0].contacts.length+rows[1].contacts.length,2);
 assert.equal(rows[0].evidence[0].identityEligible,false);
});
test('imports legacy cards only when a residential unit is identifiable and extracts public contacts',()=>{
 const rows=legacyCardsToResidentialProperties([
  {title:'Ferienwohnung Caluori',url:'https://tourism.test/flat',localityId:'tschiertschen',locality:'Tschiertschen',excerpt:'Kontakt info@example.test +41 81 252 18 18'},
  {title:'Hotelzimmer Deluxe',url:'https://tourism.test/hotel',localityId:'tschiertschen',excerpt:'Hotel room'},
  {title:'Tschiertschen Unterkunft privat at DuckDuckGo',url:'https://html.duckduckgo.com/html/?q=tschiertschen',localityId:'tschiertschen',excerpt:'Unterkunft privat'}
 ],new Map([['tschiertschen','Tschiertschen']]));
 assert.equal(rows.length,1);
 assert.equal(rows[0].contacts.length,2);
});



test('canonical builder searches archived locality documents around exact property anchors for intermediary contacts', async () => {
 const root = await mkdtemp(path.join(tmpdir(), 'immogr-archive-contacts-'));
 try {
  await mkdir(path.join(root, 'data/immogr/archive/chur'), { recursive:true });
  const row=property('archive-contact',{localityId:'chur',address:'Bahnhofstrasse 1, 7000 Chur',evidence:[{url:'https://catalogue.example/chur'}]});
  await writeFile(path.join(root,'data/immogr/archive/chur/properties.jsonl'),JSON.stringify(row)+'\n');
  const extractedText='Unrelated listing +41 81 999 99 99\n'.repeat(30)
   +'Wohnung Bahnhofstrasse 1, 7000 Chur\nHausverwaltung Beispiel AG\nTelefon +41 81 555 12 34\nE-Mail verwaltung@example.test\n';
  await writeFile(path.join(root,'data/immogr/archive/chur/documents.jsonl'),JSON.stringify({
   documentId:'doc-chur-contact',sourceId:'src-chur-contact',localityId:'chur',
   title:'Archived Chur accommodation guide',url:'https://archive.example/chur-guide',
   extractedText,retrievedAt:'2026-12-03T00:00:00Z'
  })+'\n');
  const summary=await buildCanonicalRegistryFromCheckout(root);
  const content=await readFile(path.join(root,'data/immogr/registry/properties.jsonl'),'utf8');
  const rows=content.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const found=rows.find(item=>item.propertyId==='archive-contact');
  assert.ok(found.contacts.some(contact=>contact.value.includes('+41 81 555 12 34') && contact.role==='property_manager'));
  assert.ok(found.contacts.some(contact=>contact.value==='verwaltung@example.test'));
  assert.ok(!found.contacts.some(contact=>contact.value.includes('+41 81 999 99 99')));
  assert.ok(found.evidence.some(item=>item.documentId==='doc-chur-contact'));
  assert.equal(summary.canonicalResidentialUnits,rows.length);
 } finally { await rm(root,{recursive:true,force:true}); }
});

test('canonical registry builder persists only staged records and emits the compact HTML derivative', async () => {
 const root = await mkdtemp(path.join(tmpdir(), 'immogr-registry-'));
 try {
  await mkdir(path.join(root, 'data/immogr/archive/chur'), { recursive: true });
  await writeFile(path.join(root, 'data/immogr/archive/chur/properties.jsonl'), JSON.stringify(property('staged', { localityId:'chur', address:'Bahnhofstrasse 1, 7000 Chur' })) + '\n');
  await mkdir(path.join(root, 'data/immogr/recovery'), { recursive:true });
  await writeFile(path.join(root, 'data/immogr/recovery/PROPERTY_CARDS_ARCHIVE_401.original.md'), [
   '# ImmoGR property cards',
   '## 2.5 Zimmer Wohnung Bahnhofstrasse 9, 7000 Chur',
   '- **Locality:** Chur',
   '- **Property address:** Bahnhofstrasse 9, 7000 Chur',
   '- **Property type:** apartment',
   '- **Characteristics:** apartment · 2.5 rooms · 55 m²',
   '- **Public contacts:** legacy-backup@example.test',
   '- **Sources:** [Archive listing](https://catalogue.example/search/chur/wohnung)'
  ].join('\n') + '\n');
  await writeFile(path.join(root, 'data/immogr/saved-cards.json'), JSON.stringify({ cards:[
   { title:'Ferienwohnung Legacy', url:'https://legacy.example/flat', localityId:'tschiertschen', excerpt:'Ferienwohnung mit Kontakt legacy@example.test' }
  ] }));
  const summary = await buildCanonicalRegistryFromCheckout(root);
  const content = await readFile(path.join(root, 'data/immogr/registry/properties.jsonl'), 'utf8');
  const rows = content.trim().split(/\r?\n/).map(line => JSON.parse(line));
  const html = await readFile(path.join(root, 'data/immogr-properties-compact.html'), 'utf8');
  assert.equal(summary.stagedPropertyRecords, 1);
  assert.equal(summary.legacyResidentialRecordsImported, 0);
  assert.equal(summary.canonicalResidentialUnits, 1);
  assert.equal(summary.backupArchiveCardsRead, 0);
  assert.equal(summary.backupResidentialCardsRecovered, 0);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].propertyId, 'staged');
  assert.ok(html.includes('id="property-staged"'));
  const canonicalFields = Object.keys(rows[0]).sort();
  assert.equal(summary.canonicalPropertyFieldCount, canonicalFields.length);
 } finally { await rm(root,{recursive:true,force:true}); }
});

test('converts LV95 and LV03 Swiss grid references into validated Google Maps links', () => {
 const lv95=swissGridToWgs84(2749599.339,1185600.675,'LV95');
 assert.deepEqual(lv95,{latitude:46.804749,longitude:9.398653});
 const lv03=swissGridToWgs84(749599.339,185600.675,'LV03');
 assert.ok(lv03);
 assert.ok(Math.abs(lv03.latitude-lv95.latitude)<0.0001);
 assert.ok(Math.abs(lv03.longitude-lv95.longitude)<0.0001);
 const url=googleMapsUrlFromSwissGrid('LV95 entrance coordinates: 2749599.339, 1185600.675');
 assert.match(url,/google\.com\/maps\/search/);
 assert.match(decodeURIComponent(url),/46\.804749,9\.398653/);
 assert.equal(googleMapsUrlFromSwissGrid('LV95 entrance coordinates: 123, 456'),null);
 assert.equal(googleMapsUrlFromSwissGrid(null),null);
});
test('property display exposes a Google Maps link but does not show raw national-grid coordinates', () => {
 const card=property('mapped',{mapReference:'LV95 entrance coordinates: 2749599.339, 1185600.675'});
 const model=toPropertyDisplayModel({id:card.propertyId,title:card.displayName,locality:'Igis',mapReference:card.mapReference});
 assert.match(model.mapUrl,/google\.com\/maps/);
 assert.equal(model.characteristics.some(value=>value.includes('2749599')),false);
 const markdown=renderPropertyCardMarkdown(model);
 assert.match(markdown,/Building entrance.*Open in Google Maps/);
});

test('P133.15 restores compact characteristics and resolves only an address-matched object detail page', () => {
 const model=toPropertyDisplayModel({
  id:'detail-link',title:'3.5 Zimmer — Via da Munt 19c, 7013 Domat/Ems',locality:'Domat/Ems',
  address:'Via da Munt 19c, 7013 Domat/Ems',unitType:'apartment',rooms:3.5,areaSqm:86,
  evidence:[
   {url:'https://www.homegate.ch/rent/apartment/city-domat-ems/matching-list',title:'Homegate results',quote:'Via da Munt 19c, 7013 Domat/Ems'},
   {url:'https://www.comparis.ch/immobilien/marktplatz/domat-ems/wohnung/mieten',title:'Comparis rental feed',quote:'Via da Munt 19c, 7013 Domat/Ems'},
   {url:'https://agency.example/impressum',title:'Agency contact',quote:'Via da Munt 19c, 7013 Domat/Ems'},
   {url:'https://www.immoscout24.ch/rent/4003363670',title:'3.5 rooms — Via da Munt 19c',quote:'3.5 rooms, Via da Munt 19c, 7013 Domat/Ems'},
   {url:'https://en.comparis.ch/immobilien/marktplatz/details/show/36796470',title:'3.5 Zimmer-Wohnung an schöner Lage, Domat/Ems',quote:'Via da Munt 19c, 7013 Domat/Ems'}
  ]
 });
 assert.equal(model.propertyUrl,'https://www.immoscout24.ch/rent/4003363670');
 assert.equal(model.propertyUrlTitle,'3.5 rooms — Via da Munt 19c');
 const visible=compactPropertyCharacteristics(model);
 assert.match(visible,/apartment/);
 assert.match(visible,/86 m²/);
 assert.doesNotMatch(visible,/3\.5 rooms/);
});

test('P133.15 rejects mismatched and equally ranked ambiguous object detail pages', () => {
 const mismatch=toPropertyDisplayModel({
  id:'mismatch',title:'Flat',locality:'Igis',address:'Dorfstrasse 5, 7206 Igis',
  evidence:[{url:'https://www.homegate.ch/rent/4001234567',title:'Listing',quote:'Dorfstrasse 9, 7206 Igis'}]
 });
 assert.equal(mismatch.propertyUrl,null);
 const ambiguous=toPropertyDisplayModel({
  id:'ambiguous',title:'Flat',locality:'Felsberg',address:'Bahnhofstrasse 4, 7012 Felsberg',
  evidence:[
   {url:'https://www.newhome.ch/de/mieten/immobilien/wohnung/dachwohnung/ort-felsberg/3.0-zimmer/detail/6224399',title:'Listing A',quote:'Bahnhofstrasse 4, 7012 Felsberg'},
   {url:'https://www.newhome.ch/de/mieten/immobilien/wohnung/wohnung/ort-felsberg/3.0-zimmer/detail/6214870',title:'Listing B',quote:'Bahnhofstrasse 4, 7012 Felsberg'}
  ]
 });
 assert.equal(ambiguous.propertyUrl,null);
});

test('saved ImmoGR cards render a direct Google Maps link for valid Swiss coordinates', async () => {
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 assert.ok(ui.includes('const mapUrl=model.mapUrl||'));
 assert.ok(ui.includes('href={mapUrl}'));
 assert.ok(ui.includes('<strong>Google Maps:</strong>'));
 assert.ok(ui.includes('Open map'));
 for(const label of ['Address:','Type and characteristics:','Property page:','Number of rooms:','Price:','Contact information:','Description:','Additional details','Filter settings','Locality index']) assert.ok(ui.includes(label),label);
 assert.doesNotMatch(ui,/\u0400-\u04FF/);
});

test('compact application cards show only essential fields before the additional disclosure and use standard blue links',async()=>{
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const propertyCard=ui.slice(ui.indexOf('function PropertyCard('),ui.indexOf('const SORTED_LOCALITIES'));
 assert.ok(propertyCard.length>0&&!propertyCard.includes('<h3'));
 for(const text of ['data-testid="immogr-additional-details"','<summary>Additional details</summary>','<strong>Address:</strong>','<strong>Type and characteristics:</strong>','<strong>Property page:</strong>','<strong>Number of rooms:</strong>','<strong>Price:</strong>',"style={{color:'#0000ee'}}",'compactPropertyCharacteristics(model)','model.propertyUrlTitle','model.description','contacts.map((item,index)']) assert.ok(ui.includes(text),text);
});
test('display model keeps rooms and a dedicated short description separate from the evidence excerpt',()=>{
 const model=toPropertyDisplayModel({id:'compact',title:'Flat',locality:'Chur',rooms:3.5,excerpt:'Address · verbose evidence quote',description:'Bright apartment near the centre'});
 assert.equal(model.rooms,3.5);
 assert.equal(model.description,'Bright apartment near the centre');
});
test('compact canonical HTML export mirrors the canonical registry and has all 45 locality sections',async()=>{
 const [html,registryText]=await Promise.all([
  readFile(new URL('../data/immogr-properties-compact.html',import.meta.url),'utf8'),
  readFile(new URL('../data/immogr/registry/properties.jsonl',import.meta.url),'utf8')
 ]);
 const registryCount=registryText.trim().split('\n').filter(Boolean).length;
 const cards=[...html.matchAll(/<article class="card"[\s\S]*?<\/article>/g)].map(match=>match[0]);
 assert.equal(cards.length,registryCount);
 assert.equal((html.match(/<section class="locality"/g)||[]).length,45);
 assert.equal((html.match(/<a href="#locality-/g)||[]).length,45);
 const primaryFields=['Address:','Type and characteristics:','Property page:','Number of rooms:','Price:','Google Maps:','Contact information:','Description:'];
 let directObjectLinks=0;
 for(const [index,card] of cards.entries()){
  const detailsAt=card.indexOf('<details>');
  const primary=card.slice(0,detailsAt<0?card.length:detailsAt);
  for(const field of primaryFields)assert.ok(primary.includes(field),'Card '+(index+1)+' is missing visible primary field: '+field);
  const objectLink=primary.match(/<p><strong>Property page:<\/strong> <a href="([^"]+)"/);
  if(objectLink){
   directObjectLinks++;
   assert.doesNotMatch(objectLink[1],/matching-list|trefferliste|marktplatz\/(?!details)|impressum|kontakt|contact/i);
  }
  assert.equal((card.match(/<details>/g)||[]).length,1);
  assert.ok(card.includes('<summary>Additional details</summary>'));
  assert.equal((card.match(/<h3\b/g)||[]).length,0);
 }
 assert.ok(directObjectLinks>0,'At least one card with verified property-specific detail evidence should have a direct object link');
 assert.ok(html.startsWith('<!doctype html><html lang="en">'));
 assert.ok(html.includes('aria-label="Locality index"'));
 for (const label of ['Address:','Type and characteristics:','Property page:','Number of rooms:','Price:','Google Maps:','Contact information:','Description:']) assert.ok(html.includes('<strong>'+label+'</strong>'),label);
 assert.ok(html.includes('<summary>Additional details</summary>'));
 assert.ok(html.includes('a,a:visited{color:#0000ee'));
});


test('canonicalizer repairs audited address, OCR contact, browser-banner, duplicate-source and rental metadata defects',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('audit-address',{address:'CHF 915, 7012 Felsberg'}),
  property('audit-phone',{address:'Phone Street 2, 7206 Igis',contacts:[{type:'phone',value:'026-12-01)'},{type:'email',value:'valid@example.test'}]}),
  property('audit-banner',{address:'Banner Street 3, 7206 Igis',description:'Sie verwenden einen veralteten Browser. Please update.'}),
  property('audit-source',{address:'Source Street 4, 7206 Igis',evidence:[{sourceId:'a',url:'https://example.test/catalogue',title:'Catalogue',quote:'first unit'},{sourceId:'b',url:'https://example.test/catalogue',title:'Catalogue',quote:'second unit'}]}),
  property('audit-rental',{address:'Rental Street 5, 7206 Igis',rentalEpisodes:[{period:'2026 — catalogue publication; exact rental dates unverified',format:'2026 — catalogue publication; exact rental dates unverified',evidenceIds:['a','a']},{period:'2026 — catalogue publication; exact rental dates unverified',format:'2026 — catalogue publication; exact rental dates unverified',evidenceIds:['b']}]})
 ]);
 const address=rows.find(x=>x.propertyId==='audit-address');
 assert.equal(address.address,null);
 assert.ok(address.reviewFlags.includes('address_field_contained_price_not_property_address'));
 const phone=rows.find(x=>x.propertyId==='audit-phone');
 assert.deepEqual(phone.contacts.map(x=>x.value),['valid@example.test']);
 assert.equal(rows.find(x=>x.propertyId==='audit-banner').description,null);
 const source=rows.find(x=>x.propertyId==='audit-source').evidence;
 assert.equal(source.length,1);
 assert.equal(source[0].evidenceOccurrences.length,2);
 const rental=rows.find(x=>x.propertyId==='audit-rental').rentalEpisodes;
 assert.equal(rental.length,1);
 assert.deepEqual(rental[0].evidenceIds,['a','b']);
 assert.equal(rental[0].period,undefined);
});
test('canonicalizer excludes hotel and non-residential collective-building listings',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('hotel',{localityId:'laax',displayName:'Peaks Place',address:'Via Uletsch 1, 7031 Laax',buildingContext:{class:'Hotelgebäude'}}),
  property('collective',{localityId:'laax',displayName:'Curnera I/6',address:'Via Prada 15, 7032 Laax Murschetg',buildingContext:{class:'Andere Gebäude für die kollektive Unterkunft'}})
 ]);
 assert.equal(rows.length,0);
});
test('canonicalizer excludes institutional Mehrfamilienhaus building-level records instead of reclassifying them as apartments',()=>{
 const multi=property('multi',{unitType:'house',displayName:'Mehrfamilienhaus — Austrasse 1A/1B, 7000 Chur',localityId:'chur',address:'Austrasse 1A/1B, 7000 Chur',roles:[{name:'Pensionskasse Graubünden',role:'other_party_per_source'}]});
 assert.equal(isBuildingLevelCandidate(multi),true);
 assert.equal(canonicalizeResidentialPropertyCandidates([multi]).length,0);
});

test('canonicalizer normalizes mixed-language price notes without discarding the original text',()=>{
 const raw="1'520 CHF / month (unverified; requires confirmation)";
 const rows=canonicalizeResidentialPropertyCandidates([property('audit-price',{address:'Price Street 6, 7206 Igis',priceText:raw})]);
 assert.equal(rows[0].priceText,"1'520 CHF / месяц (цена требует подтверждения)");
 assert.equal(rows[0].priceTextRaw,raw);
});
test('display model hides boilerplate descriptions and exposes reported area and Mehrfamilienhaus label',()=>{
 const model=toPropertyDisplayModel({id:'display-audit',title:'Mehrfamilienhaus',locality:'Chur',unitType:'apartment',buildingTypeLabel:'Mehrfamilienhaus',areaSqmReported:234,description:'Historical accommodation catalogue candidate; exact unit identity requires review.'});
 assert.equal(model.description,null);
 assert.equal(model.propertyType,'Mehrfamilienhaus');
 assert.ok(model.characteristics.some(value=>value.includes('234 m²')&&value.includes('not confirmed as dwelling area')));
});


test('GWR building area and annual price-per-square-metre are never exposed as dwelling area',()=>{
 const rows=canonicalizeResidentialPropertyCandidates([
  property('area-building',{areaSqm:281,buildingAreaSqm:281,evidence:[{sourceId:'gwr',url:'https://example.test/property',quote:'Building area: 281 m² (not dwelling area)'}]}),
  property('area-rate',{areaSqm:285,evidence:[{sourceId:'rate',url:'https://example.test/rate',quote:'CHF 285 m² / Jahr'}]})
 ]);
 assert.equal(rows.find(row=>row.propertyId==='area-building').areaSqm,null);
 assert.equal(rows.find(row=>row.propertyId==='area-building').areaSqmReported,281);
 assert.equal(rows.find(row=>row.propertyId==='area-rate').areaSqm,null);
 assert.equal(rows.find(row=>row.propertyId==='area-rate').areaSqmReported,285);
});

test('valuation candidate enriches only high-probability fields and keeps every provisional value reviewable', () => {
 const baseA=property('valuation-a',{rooms:2,areaSqm:50,buildingYear:null,buildingAreaSqm:null,buildingFloors:null,officialGwr:null,dwellingFloorText:null,dwellingStatusText:null,backupCharacteristics:'apartment'});
 const baseB=property('valuation-b',{rooms:3,areaSqm:70,buildingYear:'1900',buildingAreaSqm:120,buildingFloors:2,officialGwr:{identity:{EGID:'2',EWID:'1'},dwelling:{yearOfConstruction:'1900',rooms:'3',areaM2:'70',floorCode:'3100',status:'3004'}},dwellingFloorText:null,dwellingStatusText:null,backupCharacteristics:null});
 const candidateA={
  propertyId:'valuation-a',
  officialGwr:{identity:{EGID:'1',EGAID:'11'},building:{yearOfConstruction:'1980',areaM2:'220',floors:'4'},dwelling:null,dwellingCount:3,source:{sourceUrl:'https://www.gwr.admin.ch/de/data/supply/public_content.html',retrievedAt:'2026-12-06T00:00:00Z'}},
  valuationResearch:{schemaVersion:1,unitAttribution:{uniqueRoomsAreaSignal:true,candidates:[{EGID:'1',EGAID:'11',EWID:'2',rooms:'2',areaSqm:'50',floorCode:'3101',dwellingYear:'1980'}]},valuationFields:{buildingYear:{value:'1980',status:'building_level_only'},buildingFootprintSqm:{value:220,status:'building_level_only'},buildingFloors:{value:'4',status:'building_level_only'}},featureLeads:[{feature:'balcony',status:'textual_lead_requires_review',evidence:[{sourceId:'source-1',url:'https://example.test/apartment',title:'Exact listing',matchedText:['balcony'],quote:'The apartment has a balcony.'}]}]}
 };
 const candidateB={
  propertyId:'valuation-b',
  valuationResearch:{schemaVersion:1,unitAttribution:{uniqueRoomsAreaSignal:true,candidates:[{EGID:'2',EGAID:'22',EWID:'1',rooms:'3',areaSqm:'70',floorCode:'3100',dwellingYear:'1900'},{EGID:'2',EGAID:'22',EWID:'2',rooms:'2',areaSqm:'40',floorCode:'3101',dwellingYear:'1900'}]},valuationFields:{buildingYear:{value:'1950',status:'building_level_only'},buildingFootprintSqm:{value:180,status:'building_level_only'},buildingFloors:{value:3,status:'building_level_only'}},featureLeads:[]}
 };
 const manifest={recordCount:2,generatedAt:'2026-12-06',sourceCommit:'candidate-sha',metrics:{uniqueRoomsAreaSignalCards:2,featureLeadCards:1,featureLeadMentions:1}};
 const result=enrichCanonicalRegistry([baseA,baseB],[candidateA,candidateB],manifest,{now:'2026-12-06T15:00:00.000Z',expectedCount:2});
 const a=result.properties[0], b=result.properties[1];
 assert.equal(a.buildingYear,'1980');
 assert.equal(a.buildingAreaSqm,220);
 assert.equal(a.buildingFloors,'4');
 assert.equal(a.officialGwr.dwelling.identity.EWID,'2');
 assert.equal(result.stats.uniqueRoomsAreaSignalCards,2);
 assert.equal(result.stats.provisionalGwrDwellingAttributions,1);
 assert.equal(a.dwellingFloorText,'1. OG (GWR code 3101)');
 assert.equal(a.officialGwr.dwellingAttribution.reviewStatus,'requires_confirmation');
 assert.ok(a.reviewFlags.includes('gwr_dwelling_attribution_requires_confirmation'));
 assert.ok(a.backupCharacteristics.includes('balcony'));
 assert.ok(a.reviewFlags.includes('feature_leads_require_confirmation'));
 assert.equal(a.evidence.filter(item=>item.sourceType==='valuation_feature_lead').length,1);
 assert.equal(b.buildingYear,'1900');
 assert.equal(b.buildingAreaSqm,120);
 assert.equal(b.buildingFloors,2);
 assert.equal(b.officialGwr.dwelling.rooms,'3');
 assert.equal(b.officialGwr.dwellingAttribution.reviewStatus,'requires_confirmation');
 assert.equal(b.dwellingFloorText,'EG / Hochparterre (GWR code 3100)');
 assert.ok(b.dwellingStatusText.includes('existing dwelling'));
 assert.equal(result.stats.existingDwellingMatchesMarkedForReview,1);
 assert.ok(b.fieldConflicts.some(item=>item.field==='buildingYear'&&item.proposedValue==='1950'));
 assert.deepEqual(result.properties.map(item=>item.propertyId),['valuation-a','valuation-b']);
});


test('contact routes, named roles, confidence and provenance are visible on the primary property card', () => {
 const card = {
  id:'provisional-card',title:'Wohnung Stationsstrasse 12',locality:'Igis',rooms:3,areaSqm:75,
  buildingYear:'1980',buildingAreaSqm:220,buildingFloors:'4',dwellingFloorText:'1. OG (GWR code 3101)',
  backupCharacteristics:'apartment; Possible features (requires confirmation): balcony, parking.',
  contacts:[
   {type:'phone',value:'+41 81 000 00 01',role:'agency'},
   {type:'email',value:'office@example.test',role:'agency'},
   {type:'website',value:'https://agency.example/contact',name:'Agency contact route',role:'agency',confidence:'low',reviewStatus:'requires_confirmation',note:'Address candidate only; the exact building link is not a unit-level mandate.',source:{url:'https://agency.example/contact',title:'Agency contact page'}}
  ],
  roles:[{name:'Case Manager',role:'property_manager',confidence:'medium',note:'Named on the official team page; building-level candidate only, with no confirmed unit mandate.',sourceUrl:'https://agency.example/team'}],
  fieldEvidence:{
   rooms:{confidence:'high',reviewStatus:'requires_confirmation',note:'Unique exact rooms + area match.'},
   areaSqm:{confidence:'high',reviewStatus:'requires_confirmation',note:'Unique exact rooms + area match.'},
   buildingYear:{confidence:'high',reviewStatus:'requires_confirmation',source:{url:'https://example.test/gwr'},note:'Building-level year.'},
   buildingAreaSqm:{confidence:'high',reviewStatus:'requires_confirmation',note:'Building footprint, not dwelling area.'},
   dwellingFloorText:{confidence:'high',reviewStatus:'requires_confirmation',note:'Provisional dwelling attribution.'}
  },
  evidence:[{sourceType:'valuation_feature_lead',feature:'balcony',url:'https://example.test/feature',title:'Property listing'}]
 };
 const model=toPropertyDisplayModel(card);
 assert.equal(model.roomsRequiresConfirmation,true);
 assert.equal(model.areaRequiresConfirmation,true);
 assert.ok(model.provisionalCharacteristics.some(item=>item.label==='Building construction year'&&item.value==='1980'));
 assert.ok(model.provisionalCharacteristics.some(item=>item.label==='Possible amenities'&&item.value==='balcony, parking'));
 assert.ok(!model.characteristics.some(item=>item.includes('Building year')));
 const html=renderPropertyCardsHtml([card],[{id:'igis',name:'Igis'}]);
 const detailsStart=html.indexOf('<details>');
 const detailsEnd=html.indexOf('</details>',detailsStart);
 const primary=html.slice(html.indexOf('<article'),detailsStart);
 const additional=html.slice(detailsStart,detailsEnd);
 assert.ok(detailsStart>0);
 assert.match(additional,/Provisional characteristics — confirmation required/);
 assert.match(additional,/example\.test\/gwr/);
 assert.doesNotMatch(primary,/Provisional characteristics — confirmation required/);
 assert.match(primary,/href="tel:\+41810000001"/);
 assert.match(primary,/href="mailto:office@example\.test"/);
 assert.match(primary,/agency\.example\/contact/);
 assert.match(primary,/Agency contact route/);
 assert.match(primary,/Case Manager/);
 assert.match(primary,/Association confidence: low/);
 assert.match(primary,/Address candidate only/);
 assert.match(primary,/agency\.example\/team/);
 assert.match(additional,/agency\.example\/contact/);
 assert.match(primary,/Number of rooms:<\/strong> [\d.]+ \(\?\)/);
 assert.match(primary,/Building year: 1980 \(\?\)/);
});

test('P133.123 stored Russian research notes are shown in English without changing the record', () => {
 const card={id:'igis:1',title:'T',locality:'Igis',priceText:"CHF 1'140 / \u043c\u0435\u0441\u044f\u0446 (\u0446\u0435\u043d\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f)",contacts:[{type:'website',value:'https://example.test',role:'x',directness:'y'}]};
 const html=renderPropertyCardsHtml([card],[{id:'igis',name:'Igis'}]);
 assert.match(html,/month \(\?\)/); // D-IMMOGR-090: Owner-approved doubt mark
 assert.doesNotMatch(html,/[\u0400-\u04FF]/);
 assert.match(card.priceText,/\u043c\u0435\u0441\u044f\u0446/);
});

test('a card the Owner had removed is not brought back', async () => {
  const { ownerRemovedIds } = await import('../server/immogr/canonical-registry.ts');
  const rows = [{ propertyId: 'a', exclusion: { removedByOwner: true } }, { propertyId: 'b', exclusion: { reason: 'audit only' } }];
  assert.deepEqual([...ownerRemovedIds(rows.map(row => JSON.stringify(row)).join('\n'))], ['a']);
});

test('removing a card does not restart the finished valuation integration', () => {
  const done = { fieldEvidence: { valuationResearch: { integrationVersion: 2, sourceManifest: 'data/immogr/enrichment/review/valuation-research-candidate-manifest.json' } } };
  assert.equal(valuationAlreadyApplied([done]), true);
  assert.equal(valuationAlreadyApplied([done, { fieldEvidence: {} }]), false);
  assert.equal(valuationAlreadyApplied([]), false);
});

test('a candidate with a read page, house address, rooms and rent becomes a registry card once (D-IMMOGR-063)',()=>{
 const candidate=(id,extra={})=>({id,url:`https://flatfox.ch/en/flat/x/${id.replace(/\D/g,'')}/`,title:'3.5 Zimmer Wohnung mieten',localityId:'chur',address:'Austrasse 14, 7000 Chur',rooms:3.5,askingRentCHF:1180,askingRentPeriod:'month',listingType:'rent',manualCapture:{capturedAt:'2026-12-25'},...extra});
 const rows=[property('known',{address:'Stationsstrasse 12, 7206 Igis'})];
 const run=promoteCandidates([
  candidate('lead-100001'),
  candidate('lead-100002',{address:'Austr. 14, 7000 Chur'}),
  candidate('lead-100003',{address:'7000 Chur'}),
  candidate('lead-100004',{address:'Gasse 1, 7000 Chur',manualCapture:null}),
  candidate('lead-100005',{address:'Gasse 2, 7000 Chur',listingType:'sale'}),
  candidate('lead-100006',{address:'Gasse 3, 7000 Chur',askingRentCHF:null,listingType:'inactive',manualCapture:null}),
  candidate('lead-100007',{address:'Gasse 4, 8000 Zürich'})
 ],rows);
 assert.deepEqual(run.rows.map(row=>row.propertyId),['known','lead-100001','lead-100003','lead-100006'],'D-IMMOGR-078: a read rental without a house number moves too');
 assert.equal(run.held,1,'same address and rooms is left to the Owner');
 assert.equal(run.rows[3].registryStatus,'listing_removed');
 assert.equal(promoteCandidates([candidate('lead-100001')],run.rows).added,0,'the same advertisement never adds a second card');
 assert.equal(promoteCandidates([candidate('lead-100001')],[],[{...run.rows[1],exclusion:{removedByOwner:true}}]).added,0,'a card the Owner removed stays removed');
});

test('promotion reads a place with a suffix and a street with the place in front (D-IMMOGR-063)',()=>{
 const candidate=(id,address)=>({id,url:`https://flatfox.ch/en/flat/x/${id.replace(/\D/g,'')}/`,localityId:'chur',address,rooms:2,askingRentCHF:1400,listingType:'rent',manualCapture:{capturedAt:'2026-12-25'}});
 const known=property('known',{localityId:'bonaduz',address:'Dorfstrasse 15, 7402 Bonaduz',rooms:2,areaSqm:null});
 const run=promoteCandidates([candidate('lead-200001','Bonaduz Dorfstrasse 15, 7402 Bonaduz'),candidate('lead-200002','Via Marcau 8, 7031 Laax GR'),candidate('lead-200003','Schöne 3')],[known]);
 assert.deepEqual(run.rows.map(row=>[row.propertyId,row.localityId]),[['known','bonaduz'],['lead-200002','laax'],['lead-200003','chur']]);
 assert.equal(run.held,1);
 assert.equal(toPropertyDisplayModel(run.rows[1]).propertyUrl,'https://flatfox.ch/en/flat/x/200002');
});

test('records promoted from candidates do not reopen the one-time valuation integration',()=>{
 const done={fieldEvidence:{valuationResearch:{integrationVersion:2,sourceManifest:'data/immogr/enrichment/review/valuation-research-candidate-manifest.json'}}};
 assert.equal(valuationAlreadyApplied([done,{registryStatus:'promoted_candidate'},{registryStatus:'listing_removed'}]),true);
 assert.equal(valuationAlreadyApplied([done,{}]),false);
});

test('the same street, house and rooms behind one postcode is a possible duplicate under either village name', () => {
  const row = { propertyId: 'r', address: 'Silserweg 12, 7430 Thusis', rooms: 2.5, areaSqm: 52, evidence: [] };
  const card = { id: 'lead-300001', localityId: 'thusis', address: 'Silserweg 12, 7430 Rongellen', rooms: 2.5, areaSqm: 52, url: 'https://www.homegate.ch/rent/4003720541' };
  assert.deepEqual(matchRegistry(card, registryIndex([row])), { possible: true });
  assert.deepEqual(matchRegistry({ ...card, rooms: 3.5 }, registryIndex([row])), { possible: false });
});
