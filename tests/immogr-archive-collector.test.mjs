import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveLocalityPriority, classifyArchiveCaptureFailure, selectNextArchiveLead, buildManualDownloadQueue, selectPropertyProcessingBatch, selectPropertyProcessingLocalities, selectNextDiscoveryLocality, selectPriorityArchiveLocalities, selectDiscoveryLocalityBatch, stableArchiveId, extractArchiveHtml, extractIIIFManifest, mergeArchiveRecords, mergePropertyCardsForArchiveWrite, mayStoreArchiveOriginal, normalizeArchiveDiscoveredLinks, inferArchiveLinkLocality, canExpandArchiveSourceFamily, isSameSiteUrl, safeUrl, isArchiveJunkTitle, isArchiveJunkDocument, isArchiveSearchListingUrl, isOutsideArchivePeriod, hasLocalitySignal, isRelevantArchiveLead, prepareArchiveQueue, mayExpandArchiveQueue, shouldExpandArchiveChildren, extractArchivedRentalCandidates, isPropertyExtractionSourceFamily, isValidCurrentTourismPropertyRecord, isIrrelevantCurrentTourismSource, reconcileUnitType, isEPeriodicaBoilerplateText, parseWaybackCdxResponse, extractArchiveCatalogueLinks, parseInternetArchiveSearchResponse, isAccommodationCatalogueRecordTitle, parseSwissNewspaperSearchResults, dedupeRentalPortalPropertyRecords } from '../server/immogr/archive-collector.ts';
import { ARCHIVE_LOCALITIES, inferLocalityFromText } from '../server/immogr/archive-locality-config.ts';
import { IMMOGR_LOCALITIES } from '../server/immogr/localities.ts';
import { buildAllLocalityArchiveCards } from '../server/immogr/locality-archive.ts';

test('all-localities register is derived only from canonical registry records across the 45-locality set',()=>{
 assert.equal(IMMOGR_LOCALITIES.length,45);
 assert.ok(IMMOGR_LOCALITIES.some(item=>item.id==='chur'));
 assert.ok(IMMOGR_LOCALITIES.some(item=>item.id==='tschiertschen'));
 const archives=IMMOGR_LOCALITIES.map(locality=>({
  localityId:locality.id,localityName:locality.name,
  properties:locality.id==='chur'?[{propertyId:'chur-property-1',localityId:'chur',displayName:'Haus am Bahnhof',unitType:'house',
   evidence:[{sourceId:'chur-source',url:'https://example.org/chur-house'}]}]:[]
 }));
 const cards=buildAllLocalityArchiveCards(archives);
 assert.equal(cards.length,1);
 assert.deepEqual(cards.map(card=>card.localityId),['chur']);
 assert.ok(cards.every(card=>card.id.startsWith(card.localityId+':')));
});

test('Veridian result parser accepts article links without DuckDuckGo-specific classes and rejects catalogues',()=>{
 const query='https://www.e-newspaperarchives.ch/?a=q&hs=1&txf=txIN&txq=Chur';
 const html='<a href="?a=d&amp;d=LBP18881103-01.2.1"><span>Hotel Chur: Neues Kurhaus eröffnet</span></a>'+
 '<a class="browse-title" href="?a=d&amp;d=LBP18881103-01.2.2">Wohnungen in Chur</a>'+
 '<a href="?a=q&amp;txq=Chur">Search all newspapers</a>'+
 '<a href="/">Über die Sammlung</a>'+
 '<a href="?a=d&amp;d=LBP18881103-01">Issue-level record, not an article</a>';
 const leads=parseSwissNewspaperSearchResults(html,query,'chur');
 assert.equal(leads.length,2);
 assert.equal(leads[0].url,'https://www.e-newspaperarchives.ch/?a=d&d=LBP18881103-01.2.1');
 assert.equal(leads[0].family,'historical_newspapers_and_classifieds');
 assert.match(leads[0].title,/Chur/);
 assert.ok(leads.every(lead=>lead.sourceType==='veridian_article_permalink'));
 assert.equal(isArchiveSearchListingUrl('https://www.e-newspaperarchives.ch/?a=q&txq=Chur'),true);
});


test('Veridian article parser deduplicates www/non-www links and skips known article permalinks',()=>{
 const query='https://www.e-newspaperarchives.ch/?a=q&txq=Chur';
 const html='<a href="https://www.e-newspaperarchives.ch/?a=d&amp;d=LBP18881103-01.2.1">Duplicate article</a>'+
 '<a href="https://e-newspaperarchives.ch/?a=d&amp;d=LBP18881103-01.2.2">New article</a>';
 const leads=parseSwissNewspaperSearchResults(html,query,'chur',['https://e-newspaperarchives.ch/?a=d&d=LBP18881103-01.2.1']);
 assert.equal(leads.length,1);
 assert.match(leads[0].url,/LBP18881103-01.2.2/);
});
test('historic newspaper and archive document families are eligible for rental-card extraction',()=>{
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='chur');
 const text='1. Ferienwohnung Bergblick — 7000 Chur, 3 Zimmer, ehemals zur Ferienvermietung angeboten';
 for(const family of ['historical_newspapers_and_classifieds','wayback_discovery','e_periodica_discovery','swisscollections_bibliographic_discovery']){
  assert.equal(isPropertyExtractionSourceFamily(family),true);
  const candidates=extractArchivedRentalCandidates({documentId:'historic-'+family,sourceId:'historic-'+family,localityId:'chur',sourceFamily:family,title:'Historic local archive 2015',url:'https://example.org/archive',publishedAt:'2015-01-01'},
   {id:'chur',name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
  assert.equal(candidates.length,1,family);
  assert.equal(candidates[0].displayName,'Ferienwohnung Bergblick');
 }
 assert.equal(isPropertyExtractionSourceFamily('wikidata_discovery'),false);
});

test('historical accommodation parser extracts numbered directory entries without dash separators',()=>{
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='chur');
 const doc={documentId:'directory-chur-2015',sourceId:'directory-chur-2015',localityId:'chur',sourceFamily:'historical_accommodation_catalogues',title:'Unterkunftsverzeichnis Chur 2015',url:'https://example.org/chur-directory',publishedAt:'2015-01-01'};
 const text=['Unterkunftsverzeichnis Chur 2015','1. Alpenblick','Ferienwohnung, 3 Zimmer, 7000 Chur, Map A2','2. Bergnest','Ferienhaus, 4 Zimmer, Chur, Map B3'].join('\\n');
 const candidates=extractArchivedRentalCandidates(doc,{id:'chur',name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,2);
 assert.deepEqual(candidates.map(item=>item.displayName),['Alpenblick','Bergnest']);
 assert.equal(candidates[0].rooms,3);
 assert.equal(candidates[1].unitType,'house');
});

test('rental archive area parser ignores CHF per-square-metre tariffs and keeps the actual dwelling area',()=>{
 const locality={id:'bonaduz',name:'Bonaduz'};
 const doc={documentId:'bonaduz-area-regression',sourceId:'bonaduz-area-regression',localityId:'bonaduz',sourceFamily:'rental_portals',
  title:'Wohnung mieten in Bonaduz (7402) - Angebote',url:'https://realadvisor.ch/de/mieten/7402-bonaduz/wohnung'};
 const text=[
  'CHF 264 m² / Jahr',
  '1.5 Zimmer • 31 m² • Wohnung',
  'Dorfstrasse 34, 7402 Bonaduz',
  "CHF 1'140"
 ].join(String.fromCharCode(10));
 const candidates=extractArchivedRentalCandidates(doc,locality,text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].areaSqm,31);
 const corrected=dedupeRentalPortalPropertyRecords([{
  propertyId:'bad-area',localityId:'bonaduz',displayName:'Wohnung Dorfstrasse 34',unitType:'apartment',rooms:1.5,areaSqm:264,
  evidence:[{quote:'CHF 264 m² / Jahr — 1.5 Zimmer • 31 m² • Wohnung — Dorfstrasse 34, 7402 Bonaduz'}],
  extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'rental_portals'}
 }]);
 assert.equal(corrected[0].areaSqm,31);
});

test('unknown room-count metadata does not misclassify an entire residential unit as a hotel room',()=>{
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='chur');
 const doc={documentId:'unknown-unit-type',sourceId:'unknown-unit-type',localityId:'chur',sourceFamily:'historical_accommodation_catalogues',title:'Unterkunftsverzeichnis Chur 2015',url:'https://example.org/chur-directory',publishedAt:'2015-01-01'};
 const candidates=extractArchivedRentalCandidates(doc,{id:'chur',name:locality.canonicalName},'1. Alpenblick — Owner: Example; type unknown; rooms unknown; map A2; 7000 Chur','2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].unitType,'unknown');
});

test('self-test parses the committed Tschiertschen historical directory into individual homes',async()=>{
 const {readFile}=await import('node:fs/promises');
 const archive=await readFile(new URL('../data/immogr/archive/tschiertschen/documents.jsonl',import.meta.url),'utf8');
 const doc=archive.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line)).find(item=>item.documentId==='doc-tsch-2015-directory');
 assert.ok(doc,'calibration archive document must exist');
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='tschiertschen');
 const candidates=extractArchivedRentalCandidates(doc,{id:'tschiertschen',name:locality.canonicalName},doc.extractedText,'2026-12-02T00:00:00.000Z');
 assert.ok(candidates.length>=25,'historical directory should yield at least 25 individual property candidates');
 assert.ok(candidates.some(item=>item.displayName==='Aegerta'),'candidate names: '+candidates.slice(0,40).map(item=>item.displayName).join(' | '));
 assert.ok(candidates.some(item=>item.displayName==='Bächli'));
});

test('ImmoGR loads cards exclusively from the canonical registry before manual search',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const routes=await readFile(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(ui,/useEffect\(\(\)=>/);
 assert.match(ui,/REGISTRY_SNAPSHOT_KEY/);
 assert.match(ui,/sessionStorage\.getItem/);
 assert.match(ui,/const cards=allCards\.filter\(card=>selectedLocalities\.includes/);
 assert.match(ui,/async function loadCanonicalArchive\(\)/);
 assert.match(ui,/fetch\('\/api\/immogr\/search-all\?offset='/);
 assert.match(ui,/data-testid="immogr-locality-picker"/);
  assert.match(ui,/data-testid="immogr-locality-checkbox"/);
  assert.match(ui,/data-testid="immogr-locality-select-all"/);
  assert.match(ui,/data-testid="immogr-locality-clear-all"/);
  assert.match(ui,/selectedLocalities\.includes/);
  assert.doesNotMatch(ui,/data-testid="immogr-locality-dropdown"/);
 assert.doesNotMatch(ui,/selectorOpen|setSelectorOpen/);
 assert.match(ui,/Local search/);
 assert.match(ui,/External search/);
 assert.match(routes,/canonical_residential_property_registry/);
 assert.doesNotMatch(routes,/readSavedImmoGRCardsFromGitHub\(\{ localityId \}\)/);
 assert.doesNotMatch(routes,/mergeSavedImmoGRCardsIntoArchiveResults/);
});


test('manual archive processing targets exactly the selected locality without advancing the scheduled cursor',()=>{
 const localities=[{id:'chur'},{id:'tschiertschen'},{id:'valbella'}];
 assert.deepEqual(selectPropertyProcessingLocalities(localities,'chur','valbella'),[{id:'valbella'}]);
 assert.deepEqual(selectPropertyProcessingLocalities(localities,'chur','chur'),[{id:'chur'}]);
 assert.deepEqual(selectPropertyProcessingLocalities(localities,'chur'),[{id:'tschiertschen'},{id:'valbella'},{id:'chur'}]);
 assert.deepEqual(selectPropertyProcessingLocalities(localities,'chur','unknown'),[]);
});

test('local and external search actions keep foreground archive reads separate from scheduled extraction',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const worker=await readFile(new URL('../cloudflare/worker/worker.js',import.meta.url),'utf8');
 const processor=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 const local=ui.slice(ui.indexOf('async function runLocalSearch'),ui.indexOf('async function runExternalSearch'));
 const external=ui.slice(ui.indexOf('async function runExternalSearch'),ui.indexOf('const allCards='));
 assert.match(local,/loadCanonicalArchive\(\)/);
 assert.doesNotMatch(local,/external-search|webSearch|immogr\/process/);
 assert.match(external,/\/api\/immogr\/external-search/);
 assert.match(worker,/LEGACY_IMMOGR_ROUTE_DISABLED/);
 assert.match(processor,/selectPropertyProcessingLocalities\(PROPERTY_LOCALITIES,savedPropertyCursor,requestedLocalityId\)/);
 assert.match(processor,/priorExtraction\?\.parserVersion===PROPERTY_EXTRACTION_PARSER_VERSION&&knownTextSha&&priorExtraction\.textSha256===knownTextSha/);
 assert.match(processor,/if\(!requestedLocalityId\)\{\s*propertyProcessingCursorLocality=locality\.id/);
});

test('scheduled archive discovery visits all 45 localities in strict five-locality round-robin batches',()=>{
 const localities=ARCHIVE_LOCALITIES.map(item=>({id:item.id}));
 assert.equal(localities.length,45);
 let cursor='';
 const visited=[];
 for(let cycle=0;cycle<9;cycle++){
  const batch=selectDiscoveryLocalityBatch(localities,cursor,5);
  assert.equal(batch.length,5);
  visited.push(...batch.map(item=>item.id));
  cursor=batch[batch.length-1].id;
 }
 assert.deepEqual(visited,localities.map(item=>item.id));
 assert.equal(new Set(visited).size,45);
});

test('archive locality batches rank the lowest-card localities first and rotate ties fairly',()=>{
 const localities=ARCHIVE_LOCALITIES.map(item=>({id:item.id}));
 const cardCounts=Object.fromEntries(localities.map((item,index)=>[item.id,index<12?0:1]));
 const first=selectPriorityArchiveLocalities(localities,'',cardCounts,5);
 const second=selectPriorityArchiveLocalities(localities,first[4].id,cardCounts,5);
 const third=selectPriorityArchiveLocalities(localities,second[4].id,cardCounts,5);
 assert.deepEqual(first.map(item=>item.id),localities.slice(0,5).map(item=>item.id));
 assert.deepEqual(second.map(item=>item.id),localities.slice(5,10).map(item=>item.id));
 assert.deepEqual(third.map(item=>item.id),[...localities.slice(10,12),...localities.slice(0,3)].map(item=>item.id));
 const varied=Object.fromEntries(localities.map((item,index)=>[item.id,index]));
 assert.deepEqual(selectPriorityArchiveLocalities(localities,'',varied,5).map(item=>item.id),localities.slice(0,5).map(item=>item.id));
});

test('archive collector immediately advances past a failed URL without a retry cooldown',()=>{
 const [first,second]=ARCHIVE_LOCALITIES;
 const delayed={locality:first.id,fullCaptureStatus:'pending',nextAttemptAt:'2999-01-01T00:00:00.000Z',url:'https://example.org/first'};
 const next={locality:first.id,fullCaptureStatus:'pending',url:'https://example.org/second'};
 const other={locality:second.id,fullCaptureStatus:'pending',url:'https://example.org/other'};
 assert.equal(selectNextArchiveLead([delayed,next,other],'',[],first.id).url,delayed.url);
 assert.equal(selectNextArchiveLead([delayed,next,other],'', [delayed.url],first.id).url,next.url);
 assert.equal(selectNextArchiveLead([delayed,next,other],'', [delayed.url,next.url],first.id),null);
 assert.equal(selectNextArchiveLead([delayed,next,other]).url,delayed.url);
});

test('manual-review-only queue is not treated as queue-cleanup work',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/if\(!lead\)\{if\(rejectedRecords\|\|rejectedIrrelevant\)\{/);
 assert.doesNotMatch(collector,/if\(!lead\)\{if\(rejectedRecords\|\|rejectedIrrelevant\|\|manualReviewCount\)\{/);
});

test('manual-download queue exposes actionable URLs without mislabeling unavailable sources',()=>{
 const queue=JSON.parse(buildManualDownloadQueue([
  {locality:'chur',title:'OCR PDF',url:'https://example.org/ocr.pdf',family:'public_documents_and_maps',fullCaptureStatus:'manual_review',captureReason:'PDF_NO_SELECTABLE_TEXT_OCR_REQUIRED'},
  {locality:'chur',title:'Blocked page',url:'https://example.org/blocked',family:'municipal_and_tourism_archives',fullCaptureStatus:'manual_review',lastError:'SOURCE_HTTP_403'},
  {locality:'chur',title:'Missing page',url:'https://example.org/missing',family:'public_documents_and_maps',fullCaptureStatus:'manual_review',lastError:'SOURCE_HTTP_404'},
  {locality:'chur',title:'Timed out source',url:'https://example.org/timeout',family:'public_documents_and_maps',fullCaptureStatus:'manual_review',manualReviewReason:'AUTO_FETCH_FAILED_MANUAL_ACTION_REQUIRED: TimeoutError'}
 ],'2026-12-03T00:00:00.000Z'));
 assert.equal(queue.totalManualReview,4);
 assert.equal(queue.manualDownloadCandidates,1);
 assert.equal(queue.manualAccessCheckCandidates,1);
 assert.equal(queue.manualActionRequiredCandidates,1);
 const blocked=queue.manualReviewItems.find(row=>row.url==='https://example.org/blocked');
 const ocr=queue.manualReviewItems.find(row=>row.url==='https://example.org/ocr.pdf');
 assert.equal(blocked.manualDownloadRequired,false);
 assert.equal(blocked.manualAccessCheckRequired,true);
 assert.equal(ocr.manualDownloadRequired,true);
 assert.equal(ocr.manualAccessCheckRequired,false);
 const timeout=queue.manualReviewItems.find(row=>row.url==='https://example.org/timeout');
 assert.equal(timeout.manualActionRequired,true);
});

test('archive collector prioritizes localities according to the locality profile',()=>{
 const rows=[...ARCHIVE_LOCALITIES].reverse().map(locality=>({locality:locality.id,fullCaptureStatus:'pending',url:'https://example.org/'+locality.id}));
 for(const [index,locality] of ARCHIVE_LOCALITIES.entries()){
  assert.equal(selectNextArchiveLead(rows).locality,locality.id);
  assert.equal(archiveLocalityPriority(locality.id),index);
  rows.find(row=>row.locality===locality.id).fullCaptureStatus='captured';
 }
});

test('archive source IDs are stable and content extraction removes active markup',()=>{
 assert.equal(stableArchiveId('https://example.org/a'),stableArchiveId('https://example.org/a'));
 const parsed=extractArchiveHtml('<html><head><title>Village archive</title><script>secret()</script></head><body><h1>History</h1><p>Public village history.</p><a href="/chronik">Chronik</a></body></html>');
 assert.match(parsed.title,/Village archive/);assert.match(parsed.text,/Public village history/);assert.doesNotMatch(parsed.text,/secret/);
 assert.equal(parsed.links[0].label,'Chronik');
});

test('GitHub Actions independently schedules five-minute collection and ten-minute extraction; Render KeepAlive is liveness-only',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 const script=await readFile(new URL('../scripts/immogr-archive-collect.mjs',import.meta.url),'utf8');
 const workflow=await readFile(new URL('../.github/workflows/immogr-archive-collector.yml',import.meta.url),'utf8');
 const processor=await readFile(new URL('../.github/workflows/immogr-archive-processing.yml',import.meta.url),'utf8');
 const server=await readFile(new URL('../server.ts',import.meta.url),'utf8');
 const routes=await readFile(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 const keepAlive=await readFile(new URL('../server/keepAlive.ts',import.meta.url),'utf8');
 assert.match(collector,/const ARCHIVE_BATCH_SIZE = 5/);
 assert.match(collector,/selectDiscoveryLocalityBatch\(targets,cursor,ARCHIVE_BATCH_SIZE\)/);
 assert.match(collector,/const \[wayback,ePeriodica,swissCollections,internetArchive,swissNewspapers,commonCrawl,swissArchiveCatalogue\]=await Promise\.all/);
 assert.doesNotMatch(collector,/cooldown_24h|lastWaybackProbedAt[^\n]*24\s*\*\s*60/);
 assert.match(script,/runArchiveCollectionCycle/);
 assert.doesNotMatch(script,/runArchiveScheduledCycle/);
 assert.match(workflow,/workflow_dispatch/);
 assert.match(workflow,/cron: '1,6,11,16,21,26,31,36,41,46,51,56 \* \* \* \*'/);
 assert.match(workflow,/queue: max/);
 assert.match(processor,/workflow_dispatch/);
 assert.match(processor,/cron: '4,14,24,34,44,54 \* \* \* \*'/);
 assert.match(processor,/queue: max/);
 assert.match(server,/startKeepAlive\(\)/);
 assert.doesNotMatch(server,/onScheduledVisit/);
 assert.doesNotMatch(routes,/dispatchArchiveScheduledWorkflow/);
 assert.match(keepAlive,/MIN_GAP_MS = 12 \* 60_000/);
 assert.match(keepAlive,/MAX_GAP_MS = 12 \* 60_000/);
 assert.doesNotMatch(keepAlive,/onScheduledVisit/);
});

test('ImmoGR screen loads one all-localities registry snapshot per app mount and filters locally',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 assert.match(ui,/fetch\('\/api\/immogr\/search-all\?offset='/);
 assert.match(ui,/\},\[\]\);/);
 assert.match(ui,/REGISTRY_SNAPSHOT_KEY/);
 assert.match(ui,/sessionStorage\.setItem/);
 assert.match(ui,/const cards=allCards\.filter\(card=>selectedLocalities\.includes/);
 assert.doesNotMatch(ui,/fetch\(endpoint/);
});

test('IIIF manifest extraction records metadata and scan page references',()=>{
 const parsed=extractIIIFManifest({label:'Hotel dossier',metadata:[{label:'Title',value:'Hotel Pension Jäger'},{label:'Place and Date of Creation',value:'1945-1946'}],sequences:[{canvases:[{images:[{resource:{'@id':'https://archive.example/image/1'}}]},{images:[{resource:{'@id':'https://archive.example/image/2'}}]}]}]});
 assert.equal(parsed.title,'Hotel Pension Jäger');assert.equal(parsed.pageCount,2);assert.match(parsed.text,/1945-1946/);assert.equal(parsed.links.length,2);assert.match(parsed.links[0].label,/page 1/);
});

test('archive concurrent-write merge preserves latest-only leads and updates matching documents',()=>{
 const merged=mergeArchiveRecords(
  [{url:'https://archive.example/a',status:'pending'},{url:'https://archive.example/b',status:'pending'}],
  [{url:'https://archive.example/a',status:'captured'},{url:'https://archive.example/c',status:'pending'}],
  ['url']
 );
 assert.equal(merged.length,3);
 assert.equal(merged.find(x=>x.url==='https://archive.example/a').status,'captured');
 assert.equal(merged.find(x=>x.url==='https://archive.example/b').status,'pending');
 assert.equal(merged.find(x=>x.url==='https://archive.example/c').status,'pending');
});

test('HTML archive href attributes decode entities before URL resolution',()=>{
 const parsed=extractArchiveHtml('<a href="/fileservlet?type=file&amp;id=1000081&amp;s=abc">archive-document.pdf</a>');
 assert.equal(parsed.links[0].url,'/fileservlet?type=file&id=1000081&s=abc');
});

test('original binaries are retained only for explicitly open reuse rights',()=>{
 assert.equal(mayStoreArchiveOriginal('Public Domain Mark'),true);
 assert.equal(mayStoreArchiveOriginal('CC BY 4.0'),true);
 assert.equal(mayStoreArchiveOriginal('CC BY-SA 4.0'),true);
 assert.equal(mayStoreArchiveOriginal('CC BY-NC 4.0'),false);
 assert.equal(mayStoreArchiveOriginal('CC BY-NC-ND 4.0'),false);
 assert.equal(mayStoreArchiveOriginal('Internal use only'),false);
 assert.equal(mayStoreArchiveOriginal('pending'),false);
});

test('HTML archive links decode ampersand entities before URL resolution',()=>{
 const parsed=extractArchiveHtml('<a href="/fileservlet?id=123&amp;type=file">Download PDF</a>');
 assert.equal(parsed.links[0].url,'/fileservlet?id=123&type=file');
});

test('archive links normalize HTML entities, remove fragments and infer locality from profiles',()=>{
 const [first,second]=ARCHIVE_LOCALITIES;
 const links=normalizeArchiveDiscoveredLinks([
  {url:'#cd-page-content',label:'skip'},
  {url:'#other',label:'archive section'},
  {url:'fileservlet?type=file&amp;id=1000081&amp;s=abc',label:'archive-document.pdf'},
  {url:'https://external.example/archive.pdf',label:'external archive PDF'}
 ],'https://example.org/archive');
 assert.equal(links.length,2);
 assert.equal(links[0].url,'https://example.org/archive');
 assert.equal(links[1].url,'https://example.org/fileservlet?type=file&id=1000081&s=abc');
 assert.equal(inferArchiveLinkLocality(first.canonicalName+'.pdf','https://example.org/'+first.id,second.id),first.id);
 assert.equal(inferArchiveLinkLocality(second.canonicalName+'.pdf','https://example.org/'+second.id,first.id),second.id);
});

test('rental portal detail pages expand before unrelated locality leads are exhausted',()=>{
 const current={recordId:'portal',locality:'parpan',family:'rental_portals',title:'Ferienwohnungen in Parpan',url:'https://chalet.myswitzerland.com/ferienwohnung/parpan/',fullCaptureStatus:'captured_text'};
 const pending={recordId:'other',locality:'parpan',family:'historical_accommodation_catalogues',title:'Historical accommodation catalogue for Parpan',url:'https://example.org/archive.pdf',fullCaptureStatus:'pending'};
 assert.equal(mayExpandArchiveQueue([current,pending],current),false);
 assert.equal(shouldExpandArchiveChildren([current,pending],current),true);
 assert.equal(shouldExpandArchiveChildren([current,pending],{...current,family:'historical_accommodation_catalogues'}),false);
});
test('archive link expansion stays on the approved source host and family',()=>{
 assert.equal(canExpandArchiveSourceFamily('historical_accommodation_catalogues'),true);
 assert.equal(canExpandArchiveSourceFamily('owner_websites'),true);
 assert.equal(canExpandArchiveSourceFamily('rental_portals'),true);
 assert.equal(canExpandArchiveSourceFamily('wikipedia_discovery'),false);
 assert.equal(isSameSiteUrl('https://example.org/archive','https://example.org/file.pdf'),true);
 assert.equal(isSameSiteUrl('https://example.org/archive','https://external.example/file.pdf'),false);
});

test('collector writes permitted original bytes and includes binary byte length in cap accounting',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/updates\[originalPath\]=\{base64:capture\.originalBase64\}/);
 assert.match(collector,/updateByteLength\(content\)/);
  assert.ok(collector.includes("if(typeof content==='string'){treeItems.push({path,mode:'100644',type:'blob',content});continue;}"));
  assert.ok(collector.includes("apiRequest('/git/blobs','POST',{content:content.base64,encoding:'base64'})"));
});


test('archive URL guard blocks private IPs, local hosts, and non-HTTPS sources',()=>{
 assert.throws(()=>safeUrl('http://example.org/a'),/URL_NOT_PUBLIC_HTTPS/);
 assert.throws(()=>safeUrl('https://127.0.0.1/a'),/URL_PRIVATE_HOST/);
 assert.throws(()=>safeUrl('https://10.1.2.3/a'),/URL_PRIVATE_HOST/);
 assert.throws(()=>safeUrl('https://192.168.1.10/a'),/URL_PRIVATE_HOST/);
 assert.throws(()=>safeUrl('https://[::1]/a'),/URL_PRIVATE_HOST/);
 assert.throws(()=>safeUrl('https://user:pass@example.org/a'),/URL_NOT_PUBLIC_HTTPS/);
 assert.equal(safeUrl('https://example.org/a').hostname,'example.org');
});


test('manual PDFs are routed only to matching locality profiles and searchable as evidence', async () => {
 const { readManualUploadDocuments } = await import('../server/immogr/manual-upload-index.ts');
 const { readLocalityArchive, searchLocalityArchive } = await import('../server/immogr/locality-archive.ts');
 const routed=await Promise.all(ARCHIVE_LOCALITIES.map(async locality=>({locality,documents:await readManualUploadDocuments(locality.id)})));
 const populated=routed.filter(row=>row.documents.length>0);
 assert.ok(populated.length>0);
 assert.ok(populated.every(row=>row.documents.every(doc=>doc.localityId===row.locality.id&&doc.extractedText.length>0&&doc.sha256.length===64)));
 const selected=populated[0];
 const archive=await readLocalityArchive(selected.locality.id);
 assert.ok(archive.documents.some(doc=>doc.manualUpload===true));
 const query=selected.documents[0].title.split(/\s+/)[0];
 const result=await searchLocalityArchive(selected.locality.id,query);
 assert.ok(result.documentMatches.length>0);
 assert.ok(result.cards.every(card=>Array.isArray(card.supportingDocuments)));
});

test('archive cards expose supporting manual upload documents in the user interface', async () => {
 const { readFile } = await import('node:fs/promises');
 const ui = await readFile(new URL('../src/ImmoGR.tsx', import.meta.url), 'utf8');
 const archive = await readFile(new URL('../server/immogr/locality-archive.ts', import.meta.url), 'utf8');
 assert.match(archive, /const supportingDocuments = documentIndex\.filter/);
 assert.match(ui, /card\.supportingDocuments\?\.length/);
 assert.match(ui, /immogr-manual-supporting-documents/);
 assert.match(ui, /Documents/);
});

test('archive admission rejects known noise and requires whole-phrase locality signals',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 assert.equal(isArchiveJunkTitle('Zeige 5 mehr'),true);
 assert.equal(isArchiveJunkTitle('Zeige 4 mehr'),true);
 assert.equal(isArchiveJunkTitle('Zeige 12 mehr'),true);
 assert.equal(isArchiveJunkTitle('Zeige 45 mehr'),true);
 const noisyRows=['Zeige 4 mehr','Zeige 12 mehr','Zeige 45 mehr'].map((title,index)=>({recordId:'noise-'+index,locality:'praden',title,url:'https://www.e-periodica.ch/search?q=praden',fullCaptureStatus:'pending'}));
 const cleanedNoise=prepareArchiveQueue(noisyRows);
 assert.equal(cleanedNoise.records.length,0);
 assert.equal(cleanedNoise.rejectedJunk,3);
 assert.equal(isArchiveJunkTitle('Deutsch'),true);
 assert.equal(isArchiveJunkTitle('Les cahiers des Musées de Môtiers'),true);
 assert.equal(isArchiveJunkTitle('Vayson de Pradenne'),true);
 assert.equal(hasLocalitySignal(locality.id,'Unrelated '+locality.canonicalName.replace(/\s+/g,'')+'ish'),false);
 assert.equal(hasLocalitySignal(locality.id,locality.canonicalName),true);
 assert.equal(isRelevantArchiveLead({locality:locality.id,title:'Vayson de Pradenne',url:'https://example.org'}),false);
 assert.equal(isRelevantArchiveLead({locality:locality.id,title:'Accommodation '+locality.canonicalName,url:'https://example.org/'+locality.id}),true);
});

test('Says locality evidence rejects the ordinary English verb and requires Swiss geographic context',()=>{
 assert.equal(hasLocalitySignal('says','The report says that Switzerland should invest more.'),false);
 assert.equal(hasLocalitySignal('says','Says GR, Graubünden, Switzerland'),true);
 assert.equal(hasLocalitySignal('says','Says, Gemeinde Trimmis'),true);
 assert.equal(hasLocalitySignal('says','The CIA report says Switzerland was discussed.'),false);
});

test('collector drains the current queue before admitting another batch',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 const current={recordId:'current',locality:locality.id,title:'Current archive source',url:'https://example.org/current',fullCaptureStatus:'captured'};
 const pending={recordId:'pending',locality:locality.id,title:'Pending source Tschiertschen',url:'https://example.org/tschiertschen/pending.pdf',fullCaptureStatus:'pending'};
 assert.equal(mayExpandArchiveQueue([current,pending],current),false);
 pending.fullCaptureStatus='captured';
 assert.equal(mayExpandArchiveQueue([current,pending],current),true);
});

test('P132.27 owner-supplied PDFs enter property extraction and use the full archive text ceiling',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/MAX_UNLICENSED_EXTRACT_CHARS = MAX_TEXT_CHARS/);
 assert.match(collector,/readManualUploadDocuments\(locality\.id\)/);
 assert.match(collector,/owner_supplied_public_exports/);
});

test('P132.27 queue summary exposes locality/family statuses and 2006–2026 coverage',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/QUEUE_SUMMARY_PATH/);
 assert.match(collector,/buildArchiveYearCoverage/);
 assert.match(collector,/sourcePeriodClaims/);
 assert.match(collector,/publishedDocuments/);
 assert.match(collector,/propertyCandidates/);
});
test('P132.27 GitHub fast-forward conflicts retry and a source error does not abort the batch',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/for\(let attempt=0;attempt<4;attempt\+\+\)/);
 assert.match(collector,/message\.includes\('GITHUB_PATCH_422'\)/);
 assert.match(collector,/propertyProcessingInFlight/);
 assert.match(collector,/runArchivePropertyProcessingCycleUnlocked/);
 assert.match(collector,/for\(const localityId of localityBatch\)/);
 assert.match(collector,/status==='blocked'\|\|status==='skipped'\|\|status==='rate_limited'/);
});

test('P132.27 dated manual PDFs can produce review candidates; pre-period Jäger dossier is excluded',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 const manualIndex=await readFile(new URL('../server/immogr/manual-upload-index.ts',import.meta.url),'utf8');
 assert.ok(manualIndex.includes('reportYear=stem.match(/JB(0[6-9]|1[0-9]|2[0-6])/i)'));
 assert.ok(manualIndex.includes('publishedAt:'));
 assert.ok(collector.includes('family===\'owner_supplied_public_exports\'&&!years.length'));
 assert.ok(!collector.includes('hotel|pension|gasthof|kurhaus'));
});

test('P132.27 museum report issue numbers do not assign locality and hotel/group lodging is not a residential candidate',async()=>{
 const {readFile}=await import('node:fs/promises');
 const manualIndex=await readFile(new URL('../server/immogr/manual-upload-index.ts',import.meta.url),'utf8');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.ok(!manualIndex.includes("name.includes('jb23')"));
 assert.ok(!manualIndex.includes("name.includes('jb24')"));
 assert.ok(!collector.includes('hotel|pension|gasthof|kurhaus'));
});

test('P132.27 source and GitHub request timeouts retry with bounded backoff',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.ok(collector.includes('timeouts=[9000,18000,30000]'));
 assert.ok(collector.includes('fetchPublicWithRetries(start,requestHeaders)'));
 assert.ok(collector.includes('if(!isTimeoutError(error)||attempt===2)'));
});

test('archive queue drops search indexes, off-locality leads and junk before capture',()=>{
 const [first,second]=ARCHIVE_LOCALITIES;
 const validFirst={locality:first.id,title:first.canonicalName+' accommodation source',url:'https://example.org/'+first.id,fullCaptureStatus:'pending'};
 const validSecond={locality:second.id,title:second.canonicalName+' accommodation source',url:'https://example.org/'+second.id,fullCaptureStatus:'pending'};
 const unrelated={locality:second.id,title:'Regional archive index',url:'https://example.org/archive',fullCaptureStatus:'pending'};
 const junk={locality:first.id,title:'Vayson de Pradenne',url:'https://example.org/junk',fullCaptureStatus:'pending'};
 const search={locality:second.id,title:'Search Passugg',url:'https://api.memobase.ch/record/search?q=Passugg',fullCaptureStatus:'pending'};
 const result=prepareArchiveQueue([validFirst,validSecond,unrelated,junk,search]);
 assert.equal(result.records.length,2);
 assert.equal(result.rejectedJunk,2);
 assert.equal(result.rejectedIrrelevant,1);
 assert.ok(result.records.some(x=>x.url===validFirst.url));
 assert.ok(result.records.some(x=>x.url===validSecond.url));
});

test('manual upload parser turns unnumbered residential brochure lines into unit candidates and rejects hotel rooms',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 const doc={documentId:'manual-example-2015',sourceId:'manual-example-2015',localityId:locality.id,sourceFamily:'owner_supplied_public_exports',title:'Example_Unterkunftsverzeichnis_2015',url:'https://example.org/archive.pdf',publishedAt:'2015-01-01',retrievedAt:'2026-12-02T00:00:00.000Z'};
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Ferienwohnung Bergblick, 3 Zimmer, 72 m2\nHotel Alpenrose, 12 Zimmer, Frühstück', '2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].displayName,'Ferienwohnung Bergblick');
 assert.equal(candidates[0].unitType,'apartment');
 assert.equal(candidates[0].rentalEpisodes[0].from,'2015');
 assert.equal(candidates[0].status,'needs_review');
});

test('catalogue parser extracts only locality-linked address and public contacts',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 const doc={documentId:'manual-address-2015',sourceId:'manual-address-2015',localityId:locality.id,sourceFamily:'owner_supplied_public_exports',title:'Example_Unterkunftsverzeichnis_2015',url:'https://example.org/archive.pdf',publishedAt:'2015-01-01',retrievedAt:'2026-12-02T00:00:00.000Z'};
 const text='Ferienwohnung Bergblick — Dorfstrasse 25, 3084 Wabern — Bächli 35A, 7064 '+locality.canonicalName+' — Tel +41 81 373 12 56 — owner@example.ch';
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].address,'Bächli 35A, 7064 '+locality.canonicalName);
 assert.ok(candidates[0].contacts.some(contact=>contact.type==='phone'&&contact.value==='+41 81 373 12 56'));
 assert.ok(candidates[0].contacts.some(contact=>contact.type==='email'&&contact.value==='owner@example.ch'));
 assert.ok(candidates[0].contacts.every(contact=>contact.directness==='historical_public_listing'));
});

test('historical catalogue parser preserves named contact and off-locality postal address separately from property address',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 const doc={documentId:'historic-contact-2015',sourceId:'historic-contact-2015',localityId:locality.id,sourceFamily:'historical_accommodation_catalogues',title:locality.canonicalName+'_Unterkunftsverzeichnis_2015',url:'https://example.org/catalogue.pdf',publishedAt:'2015-01-01',retrievedAt:'2026-12-03T00:00:00.000Z'};
 const text='1. Ferienwohnung Bergblick — Max Muster; map E5; contact address Bahnhofstrasse 2, 7000 Chur; telephone +41 81 250 12 34; type apartment; rooms 3; area 70 m²; locality '+locality.canonicalName;
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].address,null,'an off-locality contact address must not be misrepresented as the property address');
 assert.ok(candidates[0].roles.some(role=>role.name==='Max Muster'&&role.contactAddress==='Bahnhofstrasse 2, 7000 Chur'));
 assert.ok(candidates[0].contacts.some(contact=>contact.type==='phone'&&contact.value==='+41 81 250 12 34'));
 assert.ok(candidates[0].evidence[0].quote.includes('contact address Bahnhofstrasse 2, 7000 Chur'));
});

test('ImmoGR property cards retain contact postal-address data while hiding the globally empty owner-address field',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const model=await readFile(new URL('../src/immogr/property-display-model.ts',import.meta.url),'utf8');
 assert.match(model,/contactAddress\?: string \| null/);
 assert.doesNotMatch(ui,/Owner \/ landlord postal address:/);
 assert.match(ui,/model\.otherParties\.map/);
 assert.match(ui,/data-testid="immogr-additional-details"/);
 assert.match(ui,/model\.ownerOrLandlord/);
 assert.match(ui,/model\.ownerPostalAddresses/);
});
test('contact coverage audit flags source contact details omitted from a card',async()=>{
 const {auditPropertyContactCoverage}=await import('../scripts/immogr-contact-audit.mjs');
 const property={propertyId:'p1',displayName:'Ferienwohnung Bergblick',roles:[],contacts:[],evidence:[{documentId:'d1',entry:'Ferienwohnung Bergblick'}]};
 const documents=[{documentId:'d1',extractedText:'Ferienwohnung Bergblick — Contact: Max Muster; contact address Bahnhofstrasse 2, 7000 Chur; telephone +41 81 250 12 34; email max@example.org'}];
 const findings=auditPropertyContactCoverage('trimmis',[property],documents);
 assert.equal(findings.length,1);
 assert.deepEqual(findings[0].missing,['phone','email','contactAddress','contactName']);
});
test('contact coverage audit prefers property-specific evidence quotes over neighbouring catalogue entries',async()=>{
 const {auditPropertyContactCoverage}=await import('../scripts/immogr-contact-audit.mjs');
 const property={propertyId:'p3',displayName:'Hasslers Hüsli',roles:[{name:'A. Margreth Duvel-Hassler',contactAddress:'Bachtelweg 1, 8132 Egg'}],contacts:[],evidence:[{documentId:'d3',entry:'Hasslers Hüsli',quote:'Hasslers Hüsli — A. Margreth Duvel-Hassler; contact address Bachtelweg 1, 8132 Egg; telephone none visible.'}]};
 const documents=[{documentId:'d3',extractedText:'Hasslers Hüsli — A. Margreth Duvel-Hassler; telephone none visible.\nNearby listing — phone +41 81 373 12 56; email neighbour@example.org'}];
 assert.deepEqual(auditPropertyContactCoverage('tschiertschen',[property],documents),[]);
});
test('contact coverage audit ignores contacts outside the matching listing context',async()=>{
 const {auditPropertyContactCoverage}=await import('../scripts/immogr-contact-audit.mjs');
 const property={propertyId:'p2',displayName:'Ferienwohnung Bergblick',roles:[],contacts:[],evidence:[{documentId:'d2',entry:'Ferienwohnung Bergblick'}]};
 const documents=[{documentId:'d2',extractedText:'Ferienwohnung Bergblick — schöne Wohnung.\nFooter contact: info@example.org +41 81 250 12 34'}];
 assert.deepEqual(auditPropertyContactCoverage('trimmis',[property],documents),[]);
});
test('catalogue parser does not borrow a following hotel address or contact',()=>{
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='chur');
 const doc={documentId:'chur-guide-2023',sourceId:'chur-guide-2023',localityId:'chur',sourceFamily:'current_tourism_catalogues',title:'Chur_Summer_Guide_2023',url:'https://example.org/chur-guide.pdf',publishedAt:'2023-01-01',retrievedAt:'2026-12-02T00:00:00.000Z'};
 const text='Solution-Grischun Apartments — self-contained apartment — Hotels in Chur — Hotel ABC — Ottostrasse 8, Chur — abc@hotelabc.ch — +41 81 254 13 13';
 const candidates=extractArchivedRentalCandidates(doc,{id:'chur',name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].address,null);
 assert.equal(candidates[0].contacts.length,0);
 assert.ok(!candidates[0].evidence[0].quote.includes('Hotels in Chur'));
 assert.ok(!candidates[0].evidence[0].quote.includes('Hotel ABC'));
 assert.equal(candidates[0].evidence[0].quote,'Solution-Grischun Apartments — self-contained apartment');
});

test('catalogue parser does not treat a room count as a street address',()=>{
 const locality=ARCHIVE_LOCALITIES.find(item=>item.id==='tschiertschen');
 const doc={documentId:'tsch-room-2015',sourceId:'tsch-room-2015',localityId:'tschiertschen',sourceFamily:'historical_accommodation_catalogues',title:'Tschiertschen_Accommodation_2015',url:'https://example.org/tsch.pdf',publishedAt:'2015-01-01',retrievedAt:'2026-12-02T00:00:00.000Z'};
 const text='Ferienwohnung Bergblick — 3 rooms — beds 5 — contact address 7064 Tschiertschen — Tel +41 81 373 11 06';
 const candidates=extractArchivedRentalCandidates(doc,{id:'tschiertschen',name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].address,null);
});

test('manual brochure section headings classify coded holiday-apartment entries but not hotel rows',()=>{
 const locality=ARCHIVE_LOCALITIES[0];
 const doc={documentId:'manual-guide-2023',sourceId:'manual-guide-2023',localityId:locality.id,sourceFamily:'owner_supplied_public_exports',title:'Example_Sommer_Guide_2023',url:'https://example.org/guide.pdf',publishedAt:'2023-01-01',retrievedAt:'2026-12-02T00:00:00.000Z'};
 const text='Ferienwohnungen | Holiday apartments\\nA Ferienwohnung Lindenhof, Main Street 1, '+locality.canonicalName+'\\nHotels\\nB Hotel Example, Main Street 2, '+locality.canonicalName;
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},text,'2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].displayName,'Ferienwohnung Lindenhof');
 assert.equal(candidates[0].unitType,'apartment');
});

test('manual upload filename routing uses locality profile aliases and whole-phrase matching',async()=>{
 const {localityForFilename}=await import('../server/immogr/manual-upload-index.ts');
 for(const locality of ARCHIVE_LOCALITIES){
  assert.equal(localityForFilename(locality.canonicalName+'_Ferienwohnungen_2023.pdf'),locality.id);
 }
 assert.equal(localityForFilename('Raetisches-museum-JB23_digital.pdf'),null);
 assert.equal(localityForFilename('Churchill_history_2023.pdf'),null);
});

test('P132.27 manual PDFs are counted separately from committed documents',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.ok(collector.includes('sources:sourceRowsForManifest.length+manualDocs.length,documents:docs.length,pages:docs.reduce'));
 assert.ok(collector.includes('manualDocuments:manualDocs.length'));
 assert.ok(collector.includes('manualDocuments:manualDocs.length'));
});

test('e-periodica search result pages are discovery-only and never archived as documents',()=>{
 const searchUrl='https://www.e-periodica.ch/search?q=praden&f:type=Issue';
 const searchLead={locality:'praden',title:'Sozialwissenschaften 11',url:searchUrl,period:'Discovered as a linked public archive/document from Schweizer Frauenblatt 11',discoveredFrom:searchUrl,fullCaptureStatus:'pending'};
 assert.equal(isArchiveSearchListingUrl(searchUrl),true);
 assert.equal(isArchiveSearchListingUrl('https://swisscollections.ch/Search/Results?lookfor=praden'),true);
 assert.equal(isArchiveSearchListingUrl('https://web.archive.org/cdx/search/cdx?url=example.org'),true);
 assert.equal(isArchiveSearchListingUrl('https://api.memobase.ch/record/search?q=praden'),true);
 assert.equal(isArchiveSearchListingUrl('https://de.wikipedia.org/w/api.php?action=query&list=search&srsearch=Praden'),true);
 assert.equal(isArchiveSearchListingUrl('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=Passugg'),true);
 assert.equal(isArchiveSearchListingUrl('https://www.googleapis.com/books/v1/volumes?q=Chur'),true);
 assert.equal(isRelevantArchiveLead(searchLead),false);
 const prepared=prepareArchiveQueue([searchLead]);
 assert.equal(prepared.records.length,0);
 assert.equal(prepared.rejectedJunk,1);
 const previouslyCaptured=prepareArchiveQueue([{...searchLead,fullCaptureStatus:'captured_text'}]);
 assert.equal(previouslyCaptured.records.length,0);
 assert.equal(isArchiveSearchListingUrl('https://example.org/results?lookfor=ferienwohnung'),true);
 assert.equal(isArchiveSearchListingUrl('https://web.archive.org/cdx/search/cdx?url=example.org'),true);
 assert.equal(isArchiveSearchListingUrl('https://example.org/files/unterkunftsverzeichnis.pdf'),false);
 assert.equal(isArchiveJunkDocument({title:'E–Periodica - Ein Service der ETH-Bibliothek.',publisherTitle:'Sozialwissenschaften 11',url:searchUrl}),true);
 assert.equal(isRelevantArchiveLead({locality:'praden',title:'Unterkunftsverzeichnis',url:'https://example.org/praden/unterkunftsverzeichnis.pdf',fullCaptureStatus:'pending'}),true);
});

test('archive admission and cleanup enforce each locality profile date window',()=>{
 assert.equal(isOutsideArchivePeriod('praden','Praden 1949'),true);
 assert.equal(isOutsideArchivePeriod('praden','Praden Unterkunftsverzeichnis 2015'),false);
 const outOfPeriod={locality:'praden',title:'Praden 1949',url:'https://example.org/praden/1949.pdf',period:'1949',fullCaptureStatus:'pending'};
 assert.equal(isRelevantArchiveLead(outOfPeriod),false);
 assert.equal(prepareArchiveQueue([outOfPeriod]).records.length,0);
 assert.equal(isArchiveJunkDocument({title:'Praden 1949',url:'https://example.org/praden/1949.pdf'},'praden'),true);
});

test('owner-supplied PDF extraction retains the full private archive text allowance',async()=>{
 const {readFile}=await import('node:fs/promises');
 const manualIndex=await readFile(new URL('../server/immogr/manual-upload-index.ts',import.meta.url),'utf8');
 assert.match(manualIndex,/MAX_EXTRACTED_CHARS = 1_500_000/);
 assert.match(manualIndex,/slice\(0, MAX_EXTRACTED_CHARS\)/);
 assert.doesNotMatch(manualIndex,/slice\(0,\s*2000\)/);
});

test('captured archive documents must carry a whole-phrase locality signal and are purged otherwise',()=>{
 const locality=ARCHIVE_LOCALITIES.find(x=>x.id==='praden')||ARCHIVE_LOCALITIES[0];
 assert.equal(isArchiveJunkDocument({title:'Request Rejected',publisherTitle:'Praden archive PDF',url:'https://example.org/praden.pdf'},locality.id),true);
 assert.equal(isArchiveJunkDocument({title:'Unrelated museum article',publisherTitle:'Museum journal',url:'https://example.org/article.pdf',extractedText:'A general Swiss museum record.'},locality.id),true);
 assert.equal(isArchiveJunkDocument({title:'Praden accommodation brochure',publisherTitle:'Praden Tourism',url:'https://example.org/praden.pdf',extractedText:'Ferienwohnung in Praden.'},locality.id),false);
});

test('45-locality inventory rejects search listings and off-locality leads before queue admission',async()=>{
 const {readFile}=await import('node:fs/promises');
 const inventory=JSON.parse(await readFile(new URL('../data/immogr/archive/source-inventory-4localities.json',import.meta.url),'utf8'));
 const raw=Array.isArray(inventory.records)?inventory.records:[];
 const prepared=prepareArchiveQueue(raw);
 assert.ok(prepared.records.every(row=>isRelevantArchiveLead(row)));
 assert.ok(prepared.records.every(row=>!isArchiveSearchListingUrl(row.url)&&!isArchiveJunkTitle(String(row.title||''))));
 const synthetic=prepareArchiveQueue([
  {locality:'praden',title:'Search Praden',url:'https://api.memobase.ch/record/search?q=Praden',fullCaptureStatus:'pending'},
  {locality:'chur',title:'Unrelated regional index',url:'https://example.org/archive',fullCaptureStatus:'pending'}
 ]);
 assert.equal(synthetic.rejectedJunk,1);
 assert.equal(synthetic.rejectedIrrelevant,1);
 assert.equal(synthetic.records.length,0);
});

test('official tourism catalogues parse locality-specific unnumbered apartments and exclude hotels',()=>{
 const locality=ARCHIVE_LOCALITIES.find(x=>x.id==='chur')||ARCHIVE_LOCALITIES[0];
 const doc={documentId:'chur-summer-guide-2023',sourceId:'chur-summer-guide-2023',localityId:locality.id,sourceFamily:'current_tourism_catalogues',title:'Chur Summer Guide 2023',url:'https://example.org/chur-summer-guide-2023.pdf',publishedAt:'2023-01-01'};
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Ferienwohnungen\nFerienwohnung Caluori, 7000 Chur, 3 Zimmer, 70 m2\nHotel Alpenrose, 12 Zimmer, Frühstück\nHotels\nHotel City, 20 Zimmer, 40 Betten','2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].displayName,'Ferienwohnung Caluori');
 const wrongLocality=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Ferienwohnungen\nFerienwohnung Bergblick, 7064 Tschiertschen, 3 Zimmer','2026-12-02T00:00:00.000Z');
 assert.equal(wrongLocality.length,0);
 const hotelApartment=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Ferienwohnungen\nHotel Alpenrose, self-contained Ferienwohnung, 7000 Chur, 2 Zimmer\nHotels\nHotel City, 20 Zimmer, 40 Betten','2026-12-02T00:00:00.000Z');
 assert.equal(hotelApartment.length,1);
 assert.equal(hotelApartment[0].unitType,'apartment');
});

test('regional accommodation listings join the locality line to the property entry before assignment',()=>{
 const locality=ARCHIVE_LOCALITIES.find(x=>x.id==='praden')||ARCHIVE_LOCALITIES[0];
 const doc={documentId:'praden-regional-directory',sourceId:'praden-regional-directory',localityId:locality.id,sourceFamily:'current_tourism_catalogues',title:'Praden entries in the regional Tschiertschen accommodation directory',url:'https://shop.churtourismus.ch/Tschiertschen/ukv',publishedAt:'2026-01-01'};
 const candidates=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Unterkünfte\nFerienwohnung Tobelmatte\nPraden\nTobelmatte 175\nTel. 081 000 00 00\nDetails\nLiliane&#039;s Walserhaus\nPraden\nInner Praden 30\nTel. 081 000 00 00\nDetails\nFerienhaus Aegerta\nTschiertschen\nAegerta 18\nDetails','2026-12-02T00:00:00.000Z');
 assert.equal(candidates.length,2);
 assert.deepEqual(candidates.map(x=>x.displayName),['Ferienwohnung Tobelmatte',"Liliane's Walserhaus"]);
 assert.ok(candidates.every(x=>x.evidence?.[0]?.quote?.includes('Praden')));
 assert.ok(candidates[0].evidence?.[0]?.quote?.includes('Tobelmatte 175'));
 assert.equal(candidates[1].unitType,'house');
 const noisy=extractArchivedRentalCandidates(doc,{id:locality.id,name:locality.canonicalName},'Unterkünfte\\nGuest House Chur\\ninfo@guesthouse-chur.ch\\nMögliche Belegung Zimmer/Wohnung 1\\nKOMFORT-WOHNUNG\\nCafé, Bar, Goldschmiede Atelier\\nFerienwohnung Tobelmatte\\nTschiertschen\\nAegerta 18','2026-12-02T00:00:00.000Z');
 assert.equal(noisy.length,0);
});

test('current tourism candidate reconciliation removes group listings and off-locality units',()=>{
 const pradenValid={displayName:'Ferienwohnung Tobelmatte',unitType:'apartment',extraction:{sourceFamily:'current_tourism_catalogues'},evidence:[{title:'Tschiertschen Unterkünfte',url:'https://shop.churtourismus.ch/Tschiertschen/ukv',quote:'Ferienwohnung Tobelmatte — Praden — Tobelmatte 175'}]};
 const pradenWrong={displayName:'Ferienhaus Aegerta',unitType:'house',extraction:{sourceFamily:'current_tourism_catalogues'},evidence:[{title:'Tschiertschen Unterkünfte',url:'https://shop.churtourismus.ch/Tschiertschen/ukv',quote:'Ferienhaus Aegerta — Tschiertschen — Aegerta 18'}]};
 const guestHouse={displayName:'Guest House Chur',unitType:'unknown',extraction:{sourceFamily:'current_tourism_catalogues'},evidence:[{title:'Chur Summer Guide',url:'https://chur.example/guide.pdf',quote:'Guest House Chur — 7000 Chur'}]};
 const hotelApartment={displayName:'Hotel Alpenrose',unitType:'apartment',extraction:{sourceFamily:'current_tourism_catalogues'},evidence:[{title:'Chur Summer Guide',url:'https://chur.example/guide.pdf',quote:'Hotel Alpenrose — self-contained Ferienwohnung, 7000 Chur'}]};
 const historical={displayName:'Aegerta',unitType:'house',extraction:{sourceFamily:'historical_accommodation_catalogues'},evidence:[]};
 assert.equal(isValidCurrentTourismPropertyRecord(pradenValid,'praden'),true);
 assert.equal(isValidCurrentTourismPropertyRecord(pradenWrong,'praden'),false);
 assert.equal(isValidCurrentTourismPropertyRecord(guestHouse,'chur'),false);
 assert.equal(isValidCurrentTourismPropertyRecord(hotelApartment,'chur'),true);
 assert.equal(isValidCurrentTourismPropertyRecord(historical,'tschiertschen'),true);
});

test('current tourism queues exclude unrelated attractions while retaining accommodation catalogues',()=>{
 assert.equal(isIrrelevantCurrentTourismSource('current_tourism_catalogues','Klettern und Bouldern','https://www.chur.graubuenden.ch/de/aktivitaeten/klettern-bouldern'),true);
 assert.equal(isIrrelevantCurrentTourismSource('current_tourism_catalogues','Hotels','https://www.chur.graubuenden.ch/en/booking/accommodation/hotels'),true);
 assert.equal(isIrrelevantCurrentTourismSource('current_tourism_catalogues','Holiday apartments','https://www.chur.graubuenden.ch/en/booking/accommodation/holiday-apartments'),false);
 assert.equal(isIrrelevantCurrentTourismSource('current_tourism_catalogues','Broschüren','https://www.chur.graubuenden.ch/de/service/broschueren'),true);
 assert.equal(isIrrelevantCurrentTourismSource('current_tourism_catalogues','Chur guest-card accommodation partners directory','https://www.chur.graubuenden.ch/de/angebot/gaestekarte-chur'),false);
 const locality=ARCHIVE_LOCALITIES.find(x=>x.id==='chur')||ARCHIVE_LOCALITIES[0];
 const result=prepareArchiveQueue([
  {locality:locality.id,family:'current_tourism_catalogues',title:'Klettern und Bouldern',url:'https://www.chur.graubuenden.ch/de/aktivitaeten/klettern-bouldern',period:'2023',fullCaptureStatus:'pending'},
  {locality:locality.id,family:'current_tourism_catalogues',title:'Holiday apartments Chur',url:'https://www.chur.graubuenden.ch/en/booking/accommodation/holiday-apartments',period:'2023',fullCaptureStatus:'pending'}
 ]);
 assert.equal(result.records.length,1);
 assert.equal(result.records[0].title,'Holiday apartments Chur');
 assert.equal(result.rejectedJunk,1);
 assert.equal(isArchiveJunkDocument({sourceFamily:'current_tourism_catalogues',title:'Klettern und Bouldern',url:'https://www.chur.graubuenden.ch/de/aktivitaeten/klettern-bouldern'},locality.id),true);
});

test('catalogue evidence upgrades an unknown property unit type without overwriting known types',()=>{
 assert.equal(reconcileUnitType('unknown','apartment'),'apartment');
 assert.equal(reconcileUnitType('unknown','house'),'house');
 assert.equal(reconcileUnitType('house','apartment'),'house');
 assert.equal(reconcileUnitType('apartment','unknown'),'apartment');
});

test('IIIF stubs and E-Periodica navigation shells are not treated as full archive documents',()=>{
 assert.equal(isArchiveJunkTitle('IIIF'),true);
 const shell='E–Periodica\\nWeiter zur Navigation\\nWeiter zum Inhalt\\nErweiterte Suche\\nZeitschrift\\n'.repeat(35);
 assert.equal(isEPeriodicaBoilerplateText(shell),true);
 assert.equal(isEPeriodicaBoilerplateText(shell+' Ferienwohnung in Passugg zu vermieten, 7062 Passugg.'),false);
 const locality=ARCHIVE_LOCALITIES.find(x=>x.id==='passugg')||ARCHIVE_LOCALITIES[0];
 const result=prepareArchiveQueue([{locality:locality.id,family:'e_periodica_discovery',title:'IIIF',url:'https://www.e-periodica.ch/iiif/son-006:2014:108/manifest',period:'2014',fullCaptureStatus:'pending'}]);
 assert.equal(result.records.length,0);
 assert.equal(result.rejectedJunk,1);
});

test('locality matching prefers the longest exact locality phrase when names overlap',()=>{
 assert.equal(inferLocalityFromText('Trin Digg Ferienwohnungen'), 'trin-digg');
 assert.equal(inferLocalityFromText('Sils im Domleschg historical directory'), 'sils-im-domleschg');
 assert.equal(inferLocalityFromText('Trin municipality archive'), 'trin');
});

test('Wayback CDX discovery parser keeps only successful public captures',()=>{
 const rows=parseWaybackCdxResponse(JSON.stringify([
  ['original','timestamp','statuscode','mimetype','digest'],
  ['https://www.chur.ch/archiv','20201231120000','200','text/html','abc'],
  ['https://www.chur.ch/missing','20201231120000','404','text/html','def'],
  ['https://www.chur.ch/scan.pdf','20200101000000','200','application/pdf','ghi']
 ]));
 assert.equal(rows.length,2);
 assert.equal(rows[0].original,'https://www.chur.ch/archiv');
 assert.equal(rows[1].mimetype,'application/pdf');
});

test('E-Periodica and SwissCollections catalogue discovery extracts only direct record pages',()=>{
 const e=extractArchiveCatalogueLinks('<a href="/view/htr-005/2014/0/1045">Passugg mit der Welt vernetzt</a><a href="/search?q=Passugg">Search</a>','https://www.e-periodica.ch/search?q=Passugg','/view/');
 assert.equal(e.length,1);
 assert.equal(e[0].url,'https://www.e-periodica.ch/view/htr-005/2014/0/1045');
 assert.match(e[0].title,/Passugg/);
 const s=extractArchiveCatalogueLinks('<a href="/Record/991123555019705501?sid=123">Umgebungskarte von Passugg</a><a href="/Search/Results?lookfor=Passugg">Search</a>','https://swisscollections.ch/Search/Results?lookfor=Passugg','/Record/');
 assert.equal(s.length,1);
 assert.match(s[0].url,/swisscollections\.ch\/Record\/991123555019705501/);
});

test('Internet Archive catalogue metadata parser keeps only records with identifiers',()=>{
 const parsed=parseInternetArchiveSearchResponse(JSON.stringify({response:{docs:[
  {identifier:'graubuenden-guide-2012',title:'Graubünden and Chur',date:'2012',mediatype:'texts',description:['Historical directory','Chur']},
  {title:'Missing identifier',date:'2010'}
 ]}}));
 assert.equal(parsed.length,1);
 assert.equal(parsed[0].identifier,'graubuenden-guide-2012');
 assert.match(parsed[0].description,/Chur/);
});

test('all 45 locality profiles have stable unique archive priorities',()=>{
 assert.equal(ARCHIVE_LOCALITIES.length,45);
 assert.equal(new Set(ARCHIVE_LOCALITIES.map(locality=>locality.archivePriority)).size,45);
 assert.ok(ARCHIVE_LOCALITIES.every(locality=>Number.isFinite(locality.archivePriority)));
});


test('P132.31 property processing selects a bounded round-robin locality batch',()=>{
 const localities=ARCHIVE_LOCALITIES.map(item=>({id:item.id,name:item.canonicalName}));
 const first=selectPropertyProcessingBatch(localities,'',1);
 assert.equal(first.length,1);
 assert.equal(first[0].id,localities[0].id);
 const second=selectPropertyProcessingBatch(localities,first[0].id,1);
 assert.equal(second.length,1);
 assert.equal(second[0].id,localities[1].id);
 const wrap=selectPropertyProcessingBatch(localities,localities.at(-1).id,1);
 assert.equal(wrap[0].id,localities[0].id);
 assert.equal(selectPropertyProcessingBatch(localities,'',3).length,3);
 assert.deepEqual(selectPropertyProcessingBatch([], '', 1),[]);
});


test('P132.32 discovery rotates one locality per cycle without restarting at the first locality',()=>{
 const targets=ARCHIVE_LOCALITIES.slice(0,4).map(item=>({id:item.id}));
 assert.equal(selectNextDiscoveryLocality(targets,'')?.id,targets[0].id);
 assert.equal(selectNextDiscoveryLocality(targets,targets[0].id)?.id,targets[1].id);
 assert.equal(selectNextDiscoveryLocality(targets,targets[1].id)?.id,targets[2].id);
 assert.equal(selectNextDiscoveryLocality(targets,targets[3].id)?.id,targets[0].id);
 assert.equal(selectNextDiscoveryLocality([],' '),null);
});
test('P132.32 discovery cursors advance across empty pages and Wayback has no 24-hour cooldown',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/nextPage:page>=3\?1:page\+1/);
 assert.doesNotMatch(collector,/lastWaybackProbedAt.*24\*60\*60_000/);
 assert.doesNotMatch(collector,/cooldown_24h/);
 assert.match(collector,/selectDiscoveryLocalityBatch\(targets,cursor,ARCHIVE_BATCH_SIZE\)/);
 assert.doesNotMatch(collector,/length:Math\.min\(3,targets\.length\)/);
});
test('P132.32 unchanged archive documents are not re-parsed and saved cards load before extraction',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 const cards=collector.indexOf("const storedProperties=parseJsonl(await readExistingBlobFromTree(entries,base+'/properties.jsonl')");
 const docs=collector.indexOf("const storedDocs=parseJsonl(await readExistingBlobFromTree(entries,base+'/documents.jsonl')");
 assert.ok(cards>=0&&docs>cards);
 assert.match(collector,/knownTextSha=String\(doc\.textSha256\|\|''\)/);
 assert.match(collector,/priorExtraction\?\.parserVersion===PROPERTY_EXTRACTION_PARSER_VERSION/);
 assert.match(collector,/documentExtraction:documentExtractionState/);
 assert.match(collector,/skippedUnchangedDocuments/);
 assert.match(collector,/const ARCHIVE_BATCH_SIZE = 5/);
 assert.match(collector,/const ARCHIVE_BATCH_BUDGET_MS = 240_000/);
 assert.match(collector,/inventory\.propertyProcessingCursorLocality/);
 assert.match(collector,/leadUrl:'immogr-property-processing-cursor'/);
});

test('oversized source responses are moved to manual review instead of retrying and starving the archive queue', () => {
  assert.deepEqual(classifyArchiveCaptureFailure('SOURCE_TOO_LARGE'), { permanent: true, failureClass: 'response_size_limit' });
  assert.deepEqual(classifyArchiveCaptureFailure('SOURCE_HTTP_403'), { permanent: true, failureClass: 'access_restricted_or_not_found' });
  assert.deepEqual(classifyArchiveCaptureFailure('SOURCE_HTTP_503'), { permanent: false, failureClass: 'transient' });
});


test('Swiss archival catalogue discovery requires accommodation-specific records and filters map-only records',()=>{
 assert.equal(isAccommodationCatalogueRecordTitle('Ferienwohnung Bergblick — Chur'),true);
 assert.equal(isAccommodationCatalogueRecordTitle('Unterkunftsverzeichnis Maienfeld'),true);
 assert.equal(isAccommodationCatalogueRecordTitle('Ortsplan Domat/Ems 2007'),false);
 assert.equal(isAccommodationCatalogueRecordTitle('Arosa, Langwies, Peist : Ortsplan'),false);
});

test('scheduled property extraction batch covers all 45 localities in one pass',()=>{
 const localities=ARCHIVE_LOCALITIES.map(item=>({id:item.id}));
 assert.equal(selectPropertyProcessingBatch(localities,'').length,45);
});


test('generated archive candidates require locality-linked residential evidence and reject budget-text false positives',()=>{
 const falseBudget={displayName:'Januar 2026 in Kraft tritt und die Abschaffung des Eigen',unitType:'unknown',extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'wayback_discovery'},evidence:[{title:'Wayback snapshot candidate for Domat/Ems: Budgetbroschuere',url:'https://web.archive.org/web/20260610id_/https://www.domat-ems.ch/budget.pdf',quote:'Januar 2026 in Kraft tritt und die Abschaffung des Eigenmietwertes werden Auswirkungen auf die Einnahmen'}]};
 const unrelatedCompany={displayName:'Public records indicate that Hampden Realty owns the property',unitType:'apartment',extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'internet_archive_discovery'},evidence:[{title:'WIA News 2025-07-06',url:'https://archive.org/details/wia-news_2025-07-06',quote:'Public records indicate that Hampden Realty owns the property, classified as a walk-up apartment'}]};
 const genericHotels={displayName:'Hotels',unitType:'apartment',extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'municipal_and_tourism_archives'},evidence:[{title:'Maienfeld',url:'https://www.maienfeld.ch/',quote:'Hotels — Ferienwohnungen — Restaurants — Tourismus'}]};
 assert.equal(isValidCurrentTourismPropertyRecord(falseBudget,'domat-ems'),false);
 assert.equal(isValidCurrentTourismPropertyRecord(unrelatedCompany,'st-peter'),false);
 assert.equal(isValidCurrentTourismPropertyRecord(genericHotels,'maienfeld'),false);
 const valid={displayName:'Ferienwohnung Steinbachhaus',unitType:'apartment',address:'Steinbach 1, Praden',extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'current_tourism_catalogues'},evidence:[{title:'Tschiertschen Unterkünfte',url:'https://shop.churtourismus.ch/Tschiertschen/ukv',quote:'Ferienwohnung Steinbachhaus — Praden — Steinbach 1'}]};
 assert.equal(isValidCurrentTourismPropertyRecord(valid,'praden'),true);
});


test('new in-memory candidates are validated as parser-generated before insertion',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/admissionCheckPassed:isValidCurrentTourismPropertyRecord\(\{\.\.\.candidate,extraction:\{\.\.\.\(candidate\.extraction\|\|\{\}\),method:'scheduled_archive_catalogue_parser'\}\},locality\.id\)/);
  assert.doesNotMatch(collector,/isValidCurrentTourismPropertyRecord\(\{\.\.\.candidate,extraction:\{\.\.\.\(candidate\.extraction\|\|\{\}\),method:'scheduled_archive_catalogue_parser'\}\},locality\.id\)\)continue/);
});


test('generic mention of a holiday home is not a named property card',()=>{
 const narrative={displayName:'fachfrau aus dem Aargau mit Ferienhaus in Tschiertschen',unitType:'house',address:null,extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'local_associations_and_directories'},evidence:[{title:'Pro Tschiertschen-Praden Mitteilungen 27/2024',url:'https://pro-tschiertschen-praden.ch/wp-content/uploads/2024/12/ProTsch_27-Web.pdf',quote:'fachfrau aus dem Aargau mit Ferienhaus in Tschiertschen — schreibt eine Kolumne zu den zukünftigen Chancen eines kleinen Ortes'}]};
 assert.equal(isValidCurrentTourismPropertyRecord(narrative,'praden'),false);
});



test('rental portal listing text becomes a locality-scoped property candidate',()=>{
 const doc={localityId:'bonaduz',sourceFamily:'rental_portals',title:'Wohnung mieten in Bonaduz'};
 const text="4.5 Zimmer • 72 m² • Wohnung\nVia Crusch 5, 7402 Bonaduz\nFrisch renovierte Wohnung zu vermieten\nCHF 2'400 pro Monat\nCHF 400 m² / Jahr";
 const candidates=extractArchivedRentalCandidates(doc,{id:'bonaduz',name:'Bonaduz'},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(isValidCurrentTourismPropertyRecord({...candidates[0],extraction:{...(candidates[0].extraction||{}),method:'scheduled_archive_catalogue_parser'}},'bonaduz'),true);
});


test('locality archive reads current GitHub files instead of relying on stale Render checkout',async()=>{
 const {readLocalityArchive,invalidateLocalityArchiveCache}=await import('../server/immogr/locality-archive.ts');
 const previousFetch=global.fetch;
 const previousToken=process.env.IMMOGR_GITHUB_TOKEN;
 const previousMosaicToken=process.env.MOSAIC_DATA_GITHUB_TOKEN;
 const previousRepo=process.env.IMMOGR_GITHUB_REPOSITORY;
 process.env.IMMOGR_GITHUB_TOKEN='unit-test-token';
 process.env.MOSAIC_DATA_GITHUB_TOKEN='unit-test-token';
 process.env.IMMOGR_GITHUB_REPOSITORY='ecooorg/Mosaic-data';
 const property={propertyId:'remote-card-1',localityId:'chur',displayName:'Remote archive card',unitType:'apartment',evidence:[]};
 const files=new Map([
  ['manifest.json',JSON.stringify({schemaVersion:1,localityId:'chur',totals:{propertyRecords:1}})],
  ['source-registry.json',JSON.stringify({sources:[]})],
  ['documents.jsonl',''],
  ['properties.jsonl',JSON.stringify(property)]
 ]);
 global.fetch=async(input,init)=>{
  assert.ok(String(input).includes('api.github.com/repos/ecooorg/Mosaic-data/contents/data/immogr/archive/chur/') || String(input).includes('api.github.com/repos/ecooorg/Mosaic-data/contents/data/immogr/registry/'));
  assert.equal(init.headers.Authorization,'Bearer unit-test-token');
  const file=String(input).split('/').pop().split('?')[0];
  return new Response(files.get(file)||'',{status:200,headers:{'content-type':'application/vnd.github.raw; charset=utf-8'}});
 };
 try{
  invalidateLocalityArchiveCache('chur');
  const archive=await readLocalityArchive('chur');
  assert.equal(archive.properties.length,1);
  assert.equal(archive.properties[0].displayName,'Remote archive card');
 }finally{
  invalidateLocalityArchiveCache('chur');
  global.fetch=previousFetch;
  if(previousToken===undefined)delete process.env.IMMOGR_GITHUB_TOKEN;else process.env.IMMOGR_GITHUB_TOKEN=previousToken;
  if(previousMosaicToken===undefined)delete process.env.MOSAIC_DATA_GITHUB_TOKEN;else process.env.MOSAIC_DATA_GITHUB_TOKEN=previousMosaicToken;
  if(previousRepo===undefined)delete process.env.IMMOGR_GITHUB_REPOSITORY;else process.env.IMMOGR_GITHUB_REPOSITORY=previousRepo;
 }
});


test('private locality archives never fall back to unauthenticated raw GitHub',async()=>{
 const {readArchiveRepositoryText}=await import('../server/immogr/locality-archive.ts');
 const previousFetch=global.fetch;
 const previousToken=process.env.IMMOGR_GITHUB_TOKEN;
 const previousMosaicToken=process.env.MOSAIC_DATA_GITHUB_TOKEN;
 const previousRepo=process.env.IMMOGR_GITHUB_REPOSITORY;
 delete process.env.IMMOGR_GITHUB_TOKEN;
 delete process.env.MOSAIC_DATA_GITHUB_TOKEN;
 process.env.IMMOGR_GITHUB_REPOSITORY='ecooorg/Mosaic-data';
 global.fetch=async()=>{throw new Error('Unauthenticated raw GitHub fallback must not be attempted');};
 try{
  assert.equal(await readArchiveRepositoryText('data/immogr/archive/chur/private-no-token-'+Date.now()+'.txt'),null);
 }finally{
  global.fetch=previousFetch;
  if(previousToken===undefined)delete process.env.IMMOGR_GITHUB_TOKEN;else process.env.IMMOGR_GITHUB_TOKEN=previousToken;
  if(previousMosaicToken===undefined)delete process.env.MOSAIC_DATA_GITHUB_TOKEN;else process.env.MOSAIC_DATA_GITHUB_TOKEN=previousMosaicToken;
  if(previousRepo===undefined)delete process.env.IMMOGR_GITHUB_REPOSITORY;else process.env.IMMOGR_GITHUB_REPOSITORY=previousRepo;
 }
});

test('tourism rental portal pages yield named property cards without confusing neighboring localities',()=>{
 const doc={localityId:'lenzerheide',sourceFamily:'rental_portals',title:'Ferienwohnungen in Lenzerheide | Schweiz Tourismus'};
 const text=[
  'Schweizerhof 501 Mü','Lenzerheide','1 Woche','ab CHF 1185.–','Mehr erfahren über: Schweizerhof 501 Mü',
  'Soleval Tavanera 174 Hongler','Lenzerheide','1 Woche','ab CHF 1302.–','Mehr erfahren über: Soleval Tavanera 174 Hongler'
 ].join(String.fromCharCode(10));
 const candidates=extractArchivedRentalCandidates(doc,{id:'lenzerheide',name:'Lenzerheide',canonicalName:'Lenzerheide'},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,2);
 assert.ok(candidates.some(candidate=>candidate.displayName==='Schweizerhof 501 Mü'));
 assert.ok(candidates.some(candidate=>candidate.displayName==='Soleval Tavanera 174 Hongler'));
});


test('New Search invalidates the selected locality remote archive cache before UI refresh',async()=>{
 const {readArchiveRepositoryText,invalidateLocalityArchiveCache}=await import('../server/immogr/locality-archive.ts');
 const previousFetch=global.fetch;
 const previousToken=process.env.IMMOGR_GITHUB_TOKEN;
 const previousMosaicToken=process.env.MOSAIC_DATA_GITHUB_TOKEN;
 const previousRepo=process.env.IMMOGR_GITHUB_REPOSITORY;
 process.env.IMMOGR_GITHUB_TOKEN='unit-test-token';
 process.env.MOSAIC_DATA_GITHUB_TOKEN='unit-test-token';
 process.env.IMMOGR_GITHUB_REPOSITORY='ecooorg/Mosaic-data';
 const unique='cache-invalidation-'+Date.now()+'.txt';
 let reads=0;
 global.fetch=async()=>new Response('archive-v'+(++reads),{status:200,headers:{'content-type':'text/plain'}});
 try{
  const file='data/immogr/archive/chur/'+unique;
  assert.equal(await readArchiveRepositoryText(file),'archive-v1');
  invalidateLocalityArchiveCache('chur');
  assert.equal(await readArchiveRepositoryText(file),'archive-v2');
  assert.equal(reads,2);
 }finally{
  global.fetch=previousFetch;
  if(previousToken===undefined)delete process.env.IMMOGR_GITHUB_TOKEN;else process.env.IMMOGR_GITHUB_TOKEN=previousToken;
  if(previousMosaicToken===undefined)delete process.env.MOSAIC_DATA_GITHUB_TOKEN;else process.env.MOSAIC_DATA_GITHUB_TOKEN=previousMosaicToken;
  if(previousRepo===undefined)delete process.env.IMMOGR_GITHUB_REPOSITORY;else process.env.IMMOGR_GITHUB_REPOSITORY=previousRepo;
 }
});


test('rental portal extraction keeps the selected locality and rejects portal UI labels',()=>{
 const doc={localityId:'malans',sourceFamily:'rental_portals',title:'Wohnung mieten in Malans'};
 const text=[
  '2 Zimmer • 50 m² • Wohnung','Löwengasse 1, 7208 Malans GR','CHF 1’200 pro Monat',
  '5.5 Zimmer • 204 m² • Wohnung','7208 Malans GR','CHF 3’000 pro Monat',
  '4.5 Zimmer • 90 m² • Wohnung','7310 Bad Ragaz','CHF 2’000 pro Monat'
 ].join(String.fromCharCode(10));
 const candidates=extractArchivedRentalCandidates(doc,{id:'malans',name:'Malans',canonicalName:'Malans'},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,2);
 assert.ok(candidates.every(candidate=>!candidate.displayName.includes('Bad Ragaz')));
 for(const displayName of ['10 Kinder','Anzeige','Fertig','Mietobjekt in Lenzerheide','WG-Zimmer zur Miete','3.5 Zimmer — 2026 Blaesi']){
  const noise={displayName,unitType:'apartment',address:null,extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'rental_portals'},evidence:[{title:'Ferienwohnungen in Lenzerheide',url:'https://example.com/lenzerheide',quote:'Ferienwohnungen in Lenzerheide — 1 Woche ab CHF 1185.–'}]};
  assert.equal(isValidCurrentTourismPropertyRecord(noise,'lenzerheide'),false,displayName);
 }
});


test('stale archive writes preserve every latest remote card ID and union same-ID evidence',()=>{
 const make=(id,evidence=[])=>({propertyId:id,localityId:'mastrils',displayName:id,unitType:'apartment',evidence,contacts:[],roles:[],aliases:[],rentalEpisodes:[]});
 const latest=[make('remote-a',[{sourceId:'old-a',quote:'old'}]),make('remote-b')];
 const staleProposal=[make('remote-a',[{sourceId:'new-a',quote:'new'}]),make('new-c')];
 const merged=mergePropertyCardsForArchiveWrite(latest,staleProposal);
 assert.deepEqual(merged.map(row=>row.propertyId).sort(),['new-c','remote-a','remote-b']);
 assert.deepEqual(merged.find(row=>row.propertyId==='remote-a').evidence.map(item=>item.sourceId),['old-a','new-a']);
});
test('same-address rental portal candidates retain separate card IDs and evidence',()=>{
 const base={localityId:'bonaduz',unitType:'apartment',address:'Dorfstrasse 34, 7402 Bonaduz',rooms:1.5,areaSqm:31,
  extraction:{sourceFamily:'rental_portals',method:'scheduled_archive_catalogue_parser'},rentalEpisodes:[],contacts:[],roles:[],aliases:[]};
 const merged=dedupeRentalPortalPropertyRecords([
  {...base,propertyId:'portal-a',displayName:'1.5 Zimmer — Wohnung TOP A301 Dorfstrasse 34, 7402 Bonaduz',evidence:[{sourceId:'s1',url:'https://a.example/listing',quote:'1.5 Zimmer • 31 m² • Wohnung'}]},
  {...base,propertyId:'portal-b',displayName:'1.5 Zimmer · 31 m² — Wohnung TOP A301 mieten Dorfstrasse 34, 7402 Bonaduz',evidence:[{sourceId:'s2',url:'https://b.example/listing',quote:'1.5 Zimmer • 31 m² • Wohnung'}]}
 ]);
 assert.equal(merged.length,2);
 assert.deepEqual(merged.map(row=>row.propertyId).sort(),['portal-a','portal-b']);
 assert.equal(merged.every(row=>row.evidence.length===1),true);
});
test('generic locality search-result headings are not property cards',()=>{
 for(const displayName of ['Jenins (7307)','Jenins (7307) - 3 Wohnungen zur Miete','Wohnung — 7214 Grüsch']){
  const property={displayName,unitType:'apartment',address:null,extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:'rental_portals'},evidence:[{title:'Wohnung mieten in Jenins',url:'https://example.com/jenins',quote:'Wohnung mieten in Jenins — 3 Wohnungen zur Miete ab CHF 2’000'}]};
  assert.equal(isValidCurrentTourismPropertyRecord(property,'jenins'),false,displayName);
 }
});


test('slash localities, listing area, and WG room exclusion are handled correctly',()=>{
 const doc={localityId:'domat-ems',sourceFamily:'rental_portals',title:'Wohnung mieten in Domat/Ems (7013)'};
 const text=[
  '2.5 Zimmer • 80 m² • Wohnung','Via Nova 22, 7013 Domat/Ems','CHF 1’490','CHF 224 m² / Jahr'
 ].join(String.fromCharCode(10));
 const candidates=extractArchivedRentalCandidates(doc,{id:'domat-ems',name:'Domat/Ems'},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].areaSqm,80);
 assert.match(candidates[0].displayName,/Via Nova 22/);
 const wgDoc={localityId:'felsberg',sourceFamily:'rental_portals',title:'Wohnung mieten in Felsberg (7012)'};
 const wgText=['1 Zimmer • Wohnung','7012 Felsberg','WG-Zimmer inkl eigenem Badezimmer und Ankleideraum/Büro zu vermieten','CHF 915','CHF 285 m² / Jahr'].join(String.fromCharCode(10));
 assert.equal(extractArchivedRentalCandidates(wgDoc,{id:'felsberg',name:'Felsberg'},wgText,'2026-12-03T00:00:00.000Z').length,0);
});


test('ImmoGR locality selector uses all 45 canonical names in alphabetic order',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const block=ui.match(/const LOCALITIES = \[([\s\S]*?)\] as const;/)?.[1]||'';
 const names=[...block.matchAll(/\['[^']+','([^']+)'\]/g)].map(match=>match[1]);
 assert.equal(names.length,45);
 assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'de-CH')));
 assert.deepEqual(names,['Araschgen','Bonaduz','Cazis','Chur','Churwalden','Domat/Ems','Domleschg','Felsberg','Fläsch','Flims','Grüsch','Haldenstein','Igis','Jenins','Laax','Landquart','Lenzerheide','Maienfeld','Maladers','Malans','Malix','Mastrils','Parpan','Passugg','Praden','Pratval','Reichenau','Rhäzüns','Rodels','Rothenbrunnen','Says','Scharans','Sils im Domleschg','St. Peter','Summaprada','Tamins','Thusis','Trimmis','Trin','Trin Digg','Trin Mulin','Tschiertschen','Untervaz','Valbella','Zizers']);
});
test('locality rental discovery seeds Switzerland Tourism and Flims official catalogue without search engine',async()=>{
 const {readFile}=await import('node:fs/promises');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 assert.match(collector,/deterministic_switzerland_tourism_locality_catalogue/);
 assert.match(collector,/chalet\.myswitzerland\.com\/ferienwohnung\/'\+locality\.id/);
 assert.match(collector,/shop\.flimslaax\.com\/FlimsLaax\/ukv\?lang=de/);
 assert.match(collector,/fetchOfficialTourismCatalogueSeed/);
 assert.ok(collector.includes("locality.id==='says'?'Says, GR':locality.canonicalName"));
 assert.doesNotMatch(collector,/duckduckgo|public_property_search|fetchPublicPropertySearchBatch/i);
 assert.ok(!collector.includes("new URL('https://www.bing.com/search'"));
 assert.ok(!collector.includes('fallbackQueryUrl'));
 assert.match(collector,/PROPERTY_EXTRACTION_PARSER_VERSION = 25/);
});


test('real Swiss rental portal captures produce separate locality-scoped cards for each advertised unit',()=>{
 const text=[
  'Wohnung mieten in Trimmis - 4 Angebote',
  'Wohnung mieten in Trimmis',
  'Kanton Graubünden',
  'Trimmis',
  '4 Wohnungen stehen am 3. Dezember 2026 in Trimmis zur Miete.',
  'Trimmis - 4 Wohnungen zur Miete',
  '4.5 Zimmer • 100 m² • Wohnung',
  'Montalinstrass 31, 7203 Trimmis',
  'Heller offener Wohnbereich',
  "CHF 2'250",
  'CHF 270 m² / Jahr',
  'homegate.ch',
  '1 Zimmer • 25 m² • Wohnung',
  'Galbutz 13, 7203 Trimmis',
  'Frisch renoviert',
  "CHF 850",
  'CHF 408 m² / Jahr',
  'newhome.ch',
  '4.5 Zimmer • Wohnung',
  'Rüfiwisweg 4A, 7203 Trimmis',
  'Geräumiger Wohnbereich',
  "CHF 2'275",
  'newhome.ch'
 ].join('\n');
 const doc={documentId:'realadvisor-trimmis',sourceId:'realadvisor-trimmis',localityId:'trimmis',sourceFamily:'rental_portals',title:'Wohnung mieten in Trimmis - 4 Angebote',url:'https://realadvisor.ch/de/mieten/gemeinde-trimmis/wohnung',publishedAt:'2026-12-03'};
 const candidates=extractArchivedRentalCandidates(doc,{id:'trimmis',name:'Trimmis'},text,'2026-12-03T00:00:00.000Z');
 assert.ok(candidates.length>=2,'expected separate cards for multiple Trimmis listings');
 assert.ok(candidates.some(item=>String(item.displayName).includes('Montalinstrass 31')));
 assert.ok(candidates.some(item=>String(item.displayName).includes('Galbutz 13')));
 for(const item of candidates)assert.equal(isValidCurrentTourismPropertyRecord(item,'trimmis'),true);
});


test('regional Flims-Laax rental catalogue does not assign Laax listings to Flims',()=>{
 const doc={documentId:'regional-flims-laax',sourceId:'regional-flims-laax',localityId:'flims',sourceFamily:'rental_portals',title:'Flims Laax Falera — offizielles Unterkunftsverzeichnis',url:'https://shop.flimslaax.com/FlimsLaax/ukv?lang=de'};
 const text=[
  'Laax Dorf',
  '3 Zimmer • Wohnung',
  'Via Principala 12, 7031 Laax',
  "CHF 1'800",
  'Flims',
  '4.5 Zimmer • Wohnung',
  'Via Nova 22, 7017 Flims',
  "CHF 2'500"
 ].join('\n');
 const candidates=extractArchivedRentalCandidates(doc,{id:'flims',name:'Flims'},text,'2026-12-03T00:00:00.000Z');
 assert.equal(candidates.length,1);
 assert.match(candidates[0].displayName,/7017 Flims/);
});


test('locality archive search returns only canonical residential cards for Flims and Lenzerheide',async()=>{
 const {searchLocalityArchive}=await import('../server/immogr/locality-archive.ts');
 const [flims,lenzerheide]=await Promise.all([
  searchLocalityArchive('flims'),
  searchLocalityArchive('lenzerheide')
 ]);
 assert.ok(flims.summary.propertyRecords>=1);
 assert.ok(flims.cards.length>=1);
 assert.ok(lenzerheide.summary.propertyRecords>=1);
 assert.ok(lenzerheide.cards.length>=1);
 assert.ok([...flims.cards,...lenzerheide.cards].every(card=>['apartment','house','chalet'].includes(card.unitType)));
 assert.ok(flims.cards.every(card=>card.locality==='Flims'));
 assert.ok(lenzerheide.cards.every(card=>card.locality==='Lenzerheide'));
});


test('P133.1 screen and Markdown exports share one display model and never infer owners from arbitrary roles',async()=>{
 const {toPropertyDisplayModel,renderPropertyCardsMarkdown}=await import('../src/immogr/property-display-model.ts');
 const card={
  id:'internal-property-1',title:'Ferienwohnung Bergblick',locality:'Chur',address:'Examplegasse 4',
  unitType:'apartment',rooms:3.5,areaSqm:74,priceText:'CHF 1,800 / month',status:'needs_review',
  roles:[
   {name:'Unverified owner label',role:'owner',confidence:'medium',contactAddress:'Postfach 9'},
   {name:'Confirmed Landlord',role:'landlord',confidence:'high',contactAddress:'Bahnhofstrasse 2'},
   {name:'Tourism Office',role:'tourism_office',confidence:'high'}
  ],
  contacts:[{type:'email',value:'host@example.org',role:'host',directness:'intermediary'}],
  rentalEpisodes:[{from:'2018',to:'2020',format:'seasonal rental'}],
  evidence:[{url:'https://example.org/property/ferienwohnung-bergblick-1234567890abcdef',title:'Ferienwohnung Bergblick',quote:'Ferienwohnung Bergblick at Examplegasse 4',retrievedAt:'2026-12-03T10:00:00.000Z'},{url:'https://example.org/ferienwohnungen/chur',title:'Ferienwohnungen in Chur',quote:'Ferienwohnung Bergblick at Examplegasse 4'},{url:'https://www.homegate.ch/rent/apartment/city-chur/matching-list',title:'Wohnung mieten in Chur',quote:'Ferienwohnung Bergblick at Examplegasse 4'}]
 };
 const model=toPropertyDisplayModel(card);
 assert.deepEqual(model.ownerOrLandlord,['Confirmed Landlord']);
 assert.equal(model.address,'Examplegasse 4');
 assert.ok(model.otherParties.some(item=>item.name==='Tourism Office'&&item.role==='tourism office'));
 assert.ok(model.otherParties.some(item=>item.name==='Unverified owner label'));
 assert.deepEqual(model.ownerPostalAddresses,[{name:'Confirmed Landlord',address:'Bahnhofstrasse 2'}]);
 assert.equal(model.otherParties.find(item=>item.name==='Unverified owner label').role,'unverified owner / landlord');
 assert.equal(model.contacts[0].directness,'intermediary');
 assert.equal(model.price,'CHF 1,800 / month');
 assert.equal(model.marketingStatus,'Not assessed in the available source set');
 assert.equal(model.reviewStatus,'needs_review');
 assert.match(model.rentalHistory[0],/2018–2020/);
 const markdown=renderPropertyCardsMarkdown([card]);
 assert.match(markdown,/Owner \/ landlord:\*\* Confirmed Landlord/);
 assert.match(markdown,/Other parties:.*Unverified owner label/);
 assert.match(markdown,/host@example.org/);
 assert.doesNotMatch(markdown,/Owner \/ landlord postal address:/);
 assert.doesNotMatch(markdown,/internal-property-1|Property ID|Aliases|Map reference|sha256/i);
});

test('ImmoGR UI uses the shared display model and Russian presentation labels',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 const exporter=await readFile(new URL('../scripts/immogr-property-card-export.mjs',import.meta.url),'utf8');
 const collector=await readFile(new URL('../server/immogr/archive-collector.ts',import.meta.url),'utf8');
 const canonical=await readFile(new URL('../server/immogr/canonical-registry.ts',import.meta.url),'utf8');
 assert.match(ui,/toEnglishDeep\(toPropertyDisplayModel\(stored\)\)/);
 assert.doesNotMatch(ui,/card\.roles\.map\(role=>role\.name\)/);
 assert.match(ui,/Address:/);
 assert.match(ui,/Type and characteristics:/);
 assert.match(ui,/Property page:/);
 assert.match(ui,/model\.propertyUrl/);
 assert.match(ui,/Owner \/ landlord:/);
 assert.match(ui,/Review:/);
 assert.match(ui,/Additional details/);
 assert.doesNotMatch(ui,/Additional details[\s\S]{0,200}Type and characteristics:/);
 assert.match(exporter,/renderCanonicalPropertyCardsHtml\(properties\)/);
 assert.match(exporter,/data\/immogr-properties-compact\.html/);
 assert.doesNotMatch(exporter,/PROPERTY_CARDS_ARCHIVE_401\.md|saved-cards\.json/);
 assert.doesNotMatch(exporter,/data\/immogr\/archive/);
 assert.match(collector,/renderCanonicalPropertyCardsHtml\(canonical\)/);
 assert.doesNotMatch(collector,/readExistingBlobFromTree\(entries,'data\/immogr\/saved-cards\.json'\)/);
 assert.ok(!collector.includes("updates['data/PROPERTY_CARDS_ARCHIVE_401.md']"));
 assert.doesNotMatch(collector,/renderCanonicalPropertyCardsMarkdown/);
 assert.doesNotMatch(canonical,/readFile\(path\.join\(root, 'data\/immogr\/recovery/);
});
test('compact HTML catalogue keeps every card in one uniform primary/additional layout',async()=>{
 const {renderPropertyCardsHtml}=await import('../src/immogr/property-display-model.ts');
 const html=renderPropertyCardsHtml([
  {id:'p2',title:'Zeta house',locality:'Bonaduz',address:'Dorfstrasse 2',rooms:3,priceText:'CHF 1,500 / month',contacts:[{type:'email',value:'zeta@example.org',role:'landlord'}],description:'Short description',evidence:[{url:'https://example.org/property/zeta-house-1234567890abcdef',title:'Zeta house',quote:'Zeta house at Dorfstrasse 2',page:2}]},
  {id:'p1',title:'Alpha apartment',locality:'Bonaduz',address:null,rooms:null,priceText:null,contacts:[],description:null,evidence:[]}
 ],[{id:'bonaduz',name:'Bonaduz'},{id:'chur',name:'Chur'},{id:'araschgen',name:'Araschgen'}]);
 assert.ok(html.indexOf('Araschgen')<html.indexOf('Bonaduz'));
 assert.ok(html.indexOf('id="property-p1"')<html.indexOf('id="property-p2"'));
 assert.ok(!html.includes('<h3'));
 assert.ok(html.includes('<nav class="toc"'));
 assert.ok(html.includes('<h1>Locality index</h1>'));
 assert.ok(html.includes('All-2'));
 assert.ok(html.startsWith('<!doctype html><html lang="en">'));
  assert.ok(html.includes('class="toc-list"'));
 assert.ok(html.includes('Bonaduz-2'));
 assert.ok(html.includes('Araschgen-0'));
 assert.ok(html.includes('a,a:visited{color:#0000ee'));
 assert.ok(html.includes('strong{color:#188038}'));
 assert.ok(html.includes('.missing-value{color:#d93025}'));
 assert.ok(html.includes('color:#000;font:14px/1.5'));
 assert.ok(html.includes('<span class="missing-value">Not specified</span>'));
 assert.ok(html.includes('<span class="missing-value">Description not provided</span>'));
 assert.ok(html.includes('Google Maps:'));
 assert.ok(html.includes('Contact information:'));
 assert.ok(html.includes('Description:'));
 assert.ok(html.includes('Type and characteristics:'));
 assert.ok(html.includes('Property page:'));
 assert.ok(html.includes('href=\"https://example.org/property/zeta-house-1234567890abcdef\"'));
 assert.ok(html.includes('Direct link not found'));
 assert.ok(!html.includes('Source excerpt'));
 assert.ok(html.includes('<summary>Additional details</summary>'));
 assert.ok(html.includes('Contact roles and provenance'));
 assert.ok(html.includes('No properties yet'));
 assert.equal((html.match(/class="card"/g)||[]).length,2);
});

test('ImmoGR app groups locality links into one continuous wrapping index with live counts',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 assert.ok(ui.includes('data-testid="immogr-locality-toc"'));
 assert.ok(ui.includes('immogr-toc-list'));
 assert.ok(ui.includes('All-{allFilteredCards.length}'));
 assert.ok(ui.includes('name}-{localityCounts.get(id)||0}'));
 assert.ok(ui.includes('flex-wrap:wrap'));
 // P133.142: the Candidates screen carries the same locality index with a count per locality.
 assert.ok(ui.includes('data-testid="immogr-candidate-locality-toc"'));
 assert.ok(ui.includes('All-{filteredCandidates.length}'));
 assert.ok(ui.includes('name}-{candidateCounts.get(id)||0}'));
 assert.ok(ui.includes("id={'candidate-locality-'+group.id}"));
 // P133.143: Settings filters apply to the list on screen: the Candidates list is filtered like the registry.
 assert.ok(ui.includes('filterPropertyCards(candidateCatalog||[],activeFilters)'));
 assert.ok(ui.includes("selectedLocalityId&&catalogView==='registry'"));
 assert.ok(ui.includes('data-testid="immogr-candidate-filter-empty"'));
 assert.ok(ui.includes('flex-wrap:wrap'));
 assert.ok(ui.includes('SORTED_LOCALITIES'));
 assert.ok(ui.includes('localityCounts.get(id)'));
 assert.ok(ui.includes('a,a:visited{color:#0000ee}'));
 assert.ok(ui.includes('.immogr-card strong{color:#188038}'));
 assert.ok(ui.includes('.immogr-card .immogr-missing{color:#d93025}'));
 assert.ok(ui.includes('.immogr-card{color:#000}'));
 assert.ok(ui.includes('className="immogr-missing"'));
 assert.ok(ui.includes('Evidence excerpts'));
});

test('generated compact HTML file contains all canonical cards in the same six-field primary layout',async()=>{
 const {readFile}=await import('node:fs/promises');
 const [html,registryText]=await Promise.all([
  readFile(new URL('../data/immogr-properties-compact.html',import.meta.url),'utf8'),
  readFile(new URL('../data/immogr/registry/properties.jsonl',import.meta.url),'utf8')
 ]);
  const registryCount=registryText.trim().split('\n').filter(Boolean).length;
 const cards=html.split('<article class="card"').slice(1).map(part=>part.split('</article>')[0]);
 assert.equal(cards.length,registryCount);
 assert.equal(html.split('<a href="#locality-').length-1,45);
 assert.ok(html.includes('All-'+registryCount));
 assert.ok(html.includes('class="toc-list"'));
 const toc=html.slice(html.indexOf('<div class="toc-list">'),html.indexOf('</div></nav>'));
 const localityNames=toc.split('<a href="#locality-').slice(1).map(part=>part.split('>')[1].split('<')[0].match(/^(.*)-[0-9]+$/)[1]);
 assert.deepEqual(localityNames,[...localityNames].sort((a,b)=>a.localeCompare(b,'de-CH')));
 for(const card of cards){
  for(const label of ['Address:','Number of rooms:','Price:','Google Maps:','Contact information:','Description:'])assert.ok(card.includes('<strong>'+label+'</strong>'));
  assert.equal(card.split('<summary>Additional details</summary>').length-1,1);
 }
 assert.ok(html.indexOf('<nav class="toc"')<html.indexOf('<section class="locality"'));
 assert.ok(html.includes('flex-wrap:wrap'));
 assert.ok(html.includes('a,a:visited{color:#0000ee'));
});

