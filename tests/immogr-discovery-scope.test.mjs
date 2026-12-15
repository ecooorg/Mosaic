import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractImmoGRSitemapUrls, isDiscoveryUrlInScope, resolveDiscoverySourceScope } from '../server/immogr/discovery-scope.ts';

const registry = [
  { id: 'one', name: 'One', homepageUrl: 'https://www.one.example/' },
  { id: 'two', name: 'Two', homepageUrl: 'https://two.example/en' },
  { id: 'three', name: 'Three', homepageUrl: 'https://three.example/' },
];

test('requires at least one known source and rejects unknown source IDs', () => {
  assert.equal(resolveDiscoverySourceScope([], registry).ok, false);
  assert.equal(resolveDiscoverySourceScope(['missing'], registry).ok, false);
});

test('resolves only selected source IDs to normalized hosts', () => {
  const result = resolveDiscoverySourceScope(['one'], registry);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.sources, [{ id: 'one', name: 'One', host: 'one.example' }]);
});

test('filters discovery results to selected hosts and their subdomains', () => {
  const result = resolveDiscoverySourceScope(['one'], registry);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(isDiscoveryUrlInScope('https://one.example/listing/1', result.sources), true);
  assert.equal(isDiscoveryUrlInScope('https://www.one.example/listing/1', result.sources), true);
  assert.equal(isDiscoveryUrlInScope('https://two.example/listing/1', result.sources), false);
  assert.equal(isDiscoveryUrlInScope('https://user:pass@one.example/listing/1', result.sources), false);
  assert.equal(isDiscoveryUrlInScope('javascript:alert(1)', result.sources), false);
});

test('all selected sources resolve without source-mode exclusions',()=>{
 const result=resolveDiscoverySourceScope(['one','two','three'],registry);
 assert.equal(result.ok,true);
 if(result.ok)assert.deepEqual(result.sources.map(source=>source.id),['one','two','three']);
});

test('temporary discovery includes any page mentioning a selected locality', async () => {
 const { pageMentionsSelectedLocality } = await import('../server/immogr/discovery-scope.ts');
 assert.equal(pageMentionsSelectedLocality('Tourism article about Tschiertschen', ['Tschiertschen']), true);
 assert.equal(pageMentionsSelectedLocality('TSCHIERTSCHEN village history', ['Tschiertschen']), true);
 assert.equal(pageMentionsSelectedLocality('A page about Chur only', ['Tschiertschen']), false);
});

test('nearby locality expansion gives sparse Tschiertschen a Chur-area fallback',async()=>{
 const {expandImmoGRNearbyLocalities}=await import('../server/immogr/localities.ts');
 const expanded=expandImmoGRNearbyLocalities(['tschiertschen']);
 assert.deepEqual(expanded.localityIds,['tschiertschen','chur','churwalden','malix','praden','st-peter']);
 assert.deepEqual(expanded.fallbackLocalityIds,['chur','churwalden','malix','praden','st-peter']);
 assert.deepEqual(expandImmoGRNearbyLocalities(['chur']).fallbackLocalityIds,['churwalden','malix','praden','trimmis','zizers','landquart']);
});
test('page locality evidence accepts the Tschiertschen-Praden municipal alias',async()=>{
 const {pageMentionsSelectedLocality}=await import('../server/immogr/discovery-scope.ts');
 assert.equal(pageMentionsSelectedLocality('Wohnung in Gemeinde Tschiertschen-Praden',['Tschiertschen']),true);
 assert.equal(pageMentionsSelectedLocality('Wohnung in Gemeinde Tschiertschen-Praden',['Praden']),true);
 assert.equal(pageMentionsSelectedLocality('Wohnung in Gemeinde Churwalden',['Tschiertschen']),false);
});
test('feed extraction keeps locality-matched cards separate instead of mixing feed text', async () => {
 const { parseImmoGRHtml } = await import('../server/immogr/page-parser.ts');
 const { pageMentionsSelectedLocality } = await import('../server/immogr/discovery-scope.ts');
 const html = '<html><body><nav><ul><li>Navigation link for Tschiertschen visitors only.</li></ul></nav><ul><li>Community notice: Tschiertschen village event and local announcement for residents.</li><li>Apartment notice: Chur city centre, available next month, unrelated listing details.</li></ul></body></html>';
 const page = parseImmoGRHtml(html,'https://one.example/feed');
 assert.equal(page.contentBlocks.length,2);
 const matched = page.contentBlocks.filter(block=>pageMentionsSelectedLocality(block,['Tschiertschen']));
 assert.equal(matched.length,1);
 assert.match(matched[0],/Tschiertschen/);
 assert.doesNotMatch(matched[0],/Chur/);
});

test('public sitemap traversal extracts only selected-source HTTPS URLs', () => {
 const xml = '<urlset><url><loc>https://www.one.example/en/rent?town=Chur&amp;page=2</loc></url><url><loc>https://catalog.one.example/feed</loc></url><url><loc>https://other.example/listings</loc></url><url><loc>http://one.example/insecure</loc></url></urlset>';
 assert.deepEqual(extractImmoGRSitemapUrls(xml,'one.example'),[
  'https://www.one.example/en/rent?town=Chur&page=2',
  'https://catalog.one.example/feed'
 ]);
});


test('source polling concurrency gives every source one full equal-time attempt inside each stage', async () => {
  const { sourcePollConcurrency, IMMOGR_FIRST_STAGE_BUDGET_MS, IMMOGR_RETRY_STAGE_BUDGET_MS, IMMOGR_SOURCE_ATTEMPT_TIMEOUT_MS, IMMOGR_SEARCH_TOTAL_BUDGET_MS } = await import('../server/immogr/source-poll-budget.ts');
  assert.equal(IMMOGR_SOURCE_ATTEMPT_TIMEOUT_MS, 15_000);
  assert.equal(IMMOGR_FIRST_STAGE_BUDGET_MS, 180_000);
  assert.equal(IMMOGR_RETRY_STAGE_BUDGET_MS, 120_000);
  assert.equal(IMMOGR_SEARCH_TOTAL_BUDGET_MS, 300_000);
  assert.equal(sourcePollConcurrency(32, IMMOGR_FIRST_STAGE_BUDGET_MS), 32);
  assert.equal(sourcePollConcurrency(32, IMMOGR_RETRY_STAGE_BUDGET_MS), 32);
  assert.equal(sourcePollConcurrency(12, IMMOGR_FIRST_STAGE_BUDGET_MS), 12);
  assert.equal(sourcePollConcurrency(0, IMMOGR_FIRST_STAGE_BUDGET_MS), 0);
});


test('observed locality search seeds are configured for source adapters',async()=>{const {readFileSync}=await import('node:fs');const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));assert.ok(c.sources.find(s=>s.id==='immoscout24').searchUrlTemplates.includes('https://www.immoscout24.ch/de/immobilien/mieten/ort-{slug}'));assert.ok(c.sources.find(s=>s.id==='realadvisor').searchUrlTemplatesByLocality.tschiertschen.includes('https://realadvisor.ch/de/mieten/7064-tschiertschen'));assert.ok(c.sources.find(s=>s.id==='urbanhome').searchUrlTemplates.includes('https://www.urbanhome.ch/graubuenden'));assert.ok(c.sources.find(s=>s.id==='newhome').searchUrlTemplates.includes('https://www.newhome.ch/de/mieten/suchen/haus-wohnung/kanton-graubuenden/liste'));});
test('crawl state persists and background continuation suppresses paid provider fallbacks',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/immogr_source_crawl_state/);assert.match(s,/backgroundCrawlTimer/);assert.match(s,/!req.body\?\.__backgroundResume/);});


test('each foreground search gets a new run ID and never loads historical session leads',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.doesNotMatch(s,/SELECT id FROM immogr_discovery_sessions WHERE active=true AND locality_ids/);assert.doesNotMatch(s,/SELECT canonical_url,page_title,snippet,source_id FROM immogr_discovery_leads/);assert.match(s,/search_run_id/);assert.match(s,/searchRunId/);assert.match(s,/freshLinksFound/);assert.match(s,/historicalRowsLoaded/);assert.match(s,/DO NOTHING RETURNING id/);});


test('foreground run ID is created before discovery and bound to a fresh session',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');const ui=readFileSync(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');assert.match(s,/SELECT created_at,search_run_id FROM immogr_discovery_sessions WHERE id=\$1/);assert.match(s,/DISCOVERY_RUN_MISMATCH/);assert.match(ui,/const runId = crypto\.randomUUID\(\)/);assert.ok(ui.indexOf('const runId = crypto.randomUUID()')<ui.indexOf("fetch('/api/immogr/discovery'"));assert.match(ui,/searchRunId: runId/);});


test('source crawl collapses language variants and prioritizes German rental links',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/const crawlUrlKey=/);assert.match(s,/localePriority/);assert.match(s,/fetchImmoGRPage\(requestedUrl/);assert.match(s,/visited\.has\(key\)\|\|visited\.has\(requestedUrl\)/);});


test('background continuation resumes one persisted source at a time and retains run diagnostics',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/JOIN immogr_source_crawl_state c ON c\.session_id=s\.id/);assert.match(s,/sourceIds:\[session\.source_id\]/);assert.match(s,/diagnostics=CASE WHEN \$4 THEN diagnostics ELSE \$3::jsonb END/);});


test('Render KeepAlive is a liveness-only 12-minute pinger; scheduled writers run in GitHub Actions',()=>{
 const keep=readFileSync(new URL('../server/keepAlive.ts',import.meta.url),'utf8');
 const server=readFileSync(new URL('../server.ts',import.meta.url),'utf8');
 const collector=readFileSync(new URL('../.github/workflows/immogr-archive-collector.yml',import.meta.url),'utf8');
 const processor=readFileSync(new URL('../.github/workflows/immogr-archive-processing.yml',import.meta.url),'utf8');
 assert.match(keep,/MAX_GAP_MS = 12 \* 60_000/);
 assert.match(keep,/request\('\/health', 'api', home, budget\.signal\)/);
 assert.doesNotMatch(keep,/onScheduledVisit/);
 assert.match(server,/startKeepAlive\(\)/);
 assert.match(collector,/cron: '1-56\/5 \* \* \* \*'/);
 assert.match(processor,/cron: '4-54\/10 \* \* \* \*'/);
});


test('large sitemap queues use bounded Set-based deduplication and yield to the event loop',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');const d=readFileSync(new URL('../server/immogr/discovery-scope.ts',import.meta.url),'utf8');assert.match(s,/let queueKeys=new Set<string>\(\)/);assert.match(s,/!queueKeys\.has\(key\)/);assert.match(s,/queue\.length<5000/);assert.match(s,/sitemapIndex%250===0\)await new Promise<void>\(resolve=>setImmediate\(resolve\)\)/);assert.doesNotMatch(s,/queue\.some\(\(entry\)=>crawlUrlKey\(entry\.url\)/);assert.match(d,/Math\.min\(maxUrls, 5000\)/);});


test('KeepAlive pings the dedicated public liveness endpoint only',()=>{const keep=readFileSync(new URL('../server/keepAlive.ts',import.meta.url),'utf8');const routes=readFileSync(new URL('../server/healthRoutes.ts',import.meta.url),'utf8');assert.match(keep,/request\('\/health', 'api', home, budget\.signal\)/);assert.match(routes,/app\.get\('\/health'/);assert.doesNotMatch(keep,/onScheduledVisit/);});


test('provider leads are locality hints and personal Facebook profile URLs are rejected', async () => {
 const { isFacebookPersonalProfileUrl } = await import('../server/immogr/discovery-scope.ts');
 assert.equal(isFacebookPersonalProfileUrl('https://www.facebook.com/profile.php?id=123456789'), true);
 assert.equal(isFacebookPersonalProfileUrl('https://www.facebook.com/people/Jane-Doe/123456789'), true);
 assert.equal(isFacebookPersonalProfileUrl('https://www.facebook.com/immobilien-example'), false);
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(s,/const accepted = inSelectedScope && !duplicate && !facebookProfile/);
 assert.doesNotMatch(s,/no_selected_locality_mention/);
});

test('incremental discovery page journal is persisted per source URL and bounded by the crawl page ceiling', () => {
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 const migration=readFileSync(new URL('../migrations/052_immogr_incremental_page_progress_and_lead_relevance.sql',import.meta.url),'utf8');
 assert.match(s,/INSERT INTO immogr_discovery_page_progress/);
 assert.match(s,/recordCrawlPageProgress\(seed.url,'queued','seed'/);
 assert.match(s,/recordCrawlPageProgress\(requestedUrl,'retrieved','html'/);
 assert.match(s,/recordCrawlPageProgress\(requestedUrl,'retrieved','sitemap'/);
 assert.match(migration,/PRIMARY KEY \(session_id,source_id,canonical_url\)/);
 assert.match(migration,/CREATE INDEX IF NOT EXISTS immogr_discovery_page_progress_updated_idx/);
});

test('provider locality snippets are diagnostic only; fetched-page evidence qualifies listing candidates', () => {
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(s,/const localityRelevant=pageMentionsSelectedLocality\(String\(source\.title\|\|''\)\+' '\+String\(source\.snippet\|\|''\)\+' '\+String\(source\.url\|\|''\),localityNames\)/);
 assert.match(s,/const accepted = inSelectedScope && !duplicate && !facebookProfile/);
 assert.doesNotMatch(s,/no_selected_locality_mention/);
 assert.match(s,/facebook_personal_profile/);
});


test('foreground discovery makes one bounded pass and leaves unfinished queues to provider-free continuation',()=>{
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(s,/One bounded pass per source; locality seed exceptions are 30 seconds/);
 assert.match(s,/directPollRetryStageDurationMs=0/);
 assert.match(s,/directPollRetryBudgetMs:0/);
 assert.match(s,/directPollRetryPolicy:'provider_free_background_continuation'/);
 assert.doesNotMatch(s,/pollOneSource\(entry,'retry'/);
 assert.match(s,/backgroundCrawlTimer/);
 assert.match(s,/__backgroundResume:true/);
});

test('queue budget enforces the global remainder and per-source ceiling',async()=>{
 const {limitImmoGRQueue,IMMOGR_GLOBAL_QUEUE_LIMIT,IMMOGR_PER_SOURCE_QUEUE_LIMIT}=await import('../server/immogr/discovery-queue-budget.ts');
 assert.equal(IMMOGR_GLOBAL_QUEUE_LIMIT,20000);assert.equal(IMMOGR_PER_SOURCE_QUEUE_LIMIT,5000);
 assert.equal(limitImmoGRQueue(Array.from({length:6000},(_,i)=>i),9000).length,5000);
 assert.equal(limitImmoGRQueue(Array.from({length:5000},(_,i)=>i),750).length,750);
 assert.equal(limitImmoGRQueue([1,2],0).length,0);
});

test('page classifier rejects WG, parking, hospitality, price-statistics and catalogue URLs',async()=>{
 const {classifyImmoGRPage}=await import('../server/immogr/page-classifier.ts');
 const page=(title,text='')=>({title,description:'',text,contentBlocks:[],jsonLd:[],links:[],metadata:[],microdata:[]});
 const cases=[
 ['https://realadvisor.ch/de/mieten/gemeinde-tschiertschen-praden/wg-zimmer','WG-Zimmer in Tschiertschen'],
 ['https://realadvisor.ch/de/mieten/gemeinde-tschiertschen-praden/parkplatz','Parkplatz mieten in Tschiertschen'],
 ['https://realadvisor.ch/de/mieten/7064-tschiertschen/gastfreundschaft','Gastfreundschaft Tschiertschen'],
 ['https://realadvisor.ch/de/immobilienpreise-pro-m2/7064-tschiertschen','Immobilienpreise pro m2 Tschiertschen'],
 ['https://example.ch/de/hotel/12345','Hotel Tschiertschen'],
 ['https://realadvisor.ch/de/mieten/7064-tschiertschen/wohnung','Wohnung mieten Tschiertschen']
 ];
 for(const [url,title] of cases)assert.equal(classifyImmoGRPage({page:page(title,title),pageUrl:url,localityNames:['Tschiertschen']}),'catalog',url);
});
test('page classifier requires locality in fetched content, not URL or title',async()=>{
 const {classifyImmoGRPage}=await import('../server/immogr/page-classifier.ts');
 const base={title:'Tschiertschen apartment',description:'',text:'4.5 Zimmer Wohnung zu vermieten. CHF 1’800 pro Monat.',contentBlocks:[],jsonLd:[],links:[],metadata:[],microdata:[]};
 const url='https://realadvisor.ch/de/mieten/7064-tschiertschen/wohnung/12345';
 assert.equal(classifyImmoGRPage({page:base,pageUrl:url,localityNames:['Tschiertschen']}),'other');
 assert.equal(classifyImmoGRPage({page:{...base,text:base.text+' in Tschiertschen'},pageUrl:url,localityNames:['Tschiertschen']}),'listing_detail');
});

test('expired background sessions cannot be reactivated by a resume tick',()=>{
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(s,/DISCOVERY_SESSION_EXPIRED/);
 assert.match(s,/active=CASE WHEN \$6 THEN immogr_discovery_sessions\.active ELSE true END/);
});

test('run diagnostics keep fresh, historical, fetched, verified and qualified counts separate',()=>{
 const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 for(const field of ['freshLinks','historicalDiscoveryRowsLoaded','fetchedPages','verifiedDetailPages','qualifiedListings'])assert.ok(s.includes(field),field);
});


test('configured locality search pages precede homepage and sitemap fallback seeds',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/const localitySeeds=localityIds\.flatMap/);assert.match(s,/const templateSeeds=/);assert.match(s,/queue=\[\.\.\.localitySeedsQueued,\.\.\.regionalSeeds,\.\.\.fallbackSeeds\]/);assert.ok(s.indexOf("new URL('/sitemap.xml',homepage)") < s.indexOf("new URL('/sitemap_index.xml',homepage)"));assert.match(s,/seedKind:'sitemap'/);assert.match(s,/sitemap_index\.xml/);});

test('configured locality search routes stay on the registered HTTPS source host',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));for(const source of c.sources){for(const url of [...(source.searchUrlTemplates||[]),...Object.values(source.searchUrlTemplatesByLocality||{}).flat()]){const parsed=new URL(url.replaceAll('{slug}','tschiertschen'));const home=new URL(source.homepageUrl);const host=home.hostname.toLowerCase().replace(/^www\./,'');const candidate=parsed.hostname.toLowerCase().replace(/^www\./,'');assert.equal(parsed.protocol,'https:',source.id);assert.ok(candidate===host||candidate.endsWith('.'+host),source.id+' '+url);}}});


test('verified regional and locality search routes are configured for the observed Swiss portals',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));const expected={ferienhausmiete:'https://www.ferienhausmiete.de/ferienwohnung-ferienhaus-urlaub/tschiertschen/r21673',flatfox:'https://flatfox.ch/c/de/wohnung-mieten/',tutti:'https://www.tutti.ch/de/immobilien',anibis:'https://www.anibis.ch/de/immobilien',immobilier:'https://www.immobilier.ch/de/mieten/wohnung-haus/graubunden/seite-1'};for(const [id,url] of Object.entries(expected)){const source=c.sources.find(s=>s.id===id);assert.ok(source);assert.ok((source.searchUrlTemplates||[]).includes(url)||Object.values(source.searchUrlTemplatesByLocality||{}).flat().includes(url),id);}});


test('Flatradar starts from its dedicated search route, not its marketing homepage',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));assert.ok(c.sources.find(s=>s.id==='flatradar_ch').searchUrlTemplates.includes('https://flatradar.ch/en/search'));});


test('locality seeds precede regional and fallback seeds, with bounded extended timeout',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/queue=\[\.\.\.localitySeedsQueued,\.\.\.regionalSeeds,\.\.\.fallbackSeeds\]/);assert.match(s,/item\.seedKind==='locality'&&!backgroundResume\?30_000:15_000/);assert.match(s,/hasConfiguredLocalitySeed&&!backgroundResume\?30_000:sourceTimeoutMs/);assert.match(s,/localityUrlPriority/);});

test('Jina fallback applies only to sparse JS shells and records provenance',()=>{const s=readFileSync(new URL('../server/immogr/page-fetcher.ts',import.meta.url),'utf8');assert.match(s,/sparseClientRenderedHtml/);assert.match(s,/fetchJinaReadable/);assert.match(s,/retrievalMethod/);assert.match(s,/checkRobots\(current/);assert.match(s,/if \(!response\.ok\) return \{ ok: false/);});

test('foreground providers run independently of direct-source yields and merge candidates',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/if \(!req\.body\?\.__backgroundResume && serperEnabled/);assert.match(s,/if \(!req\.body\?\.__backgroundResume && searchClient && searchModels/);assert.match(s,/directCandidateSources/);assert.match(s,/let serperPrimaryAttempted = false/);assert.match(s,/let geminiStatus =/);assert.match(s,/Foreground methods are additive/);});

test('provider URL discovery does not require locality text in snippets; page evidence remains downstream',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/const accepted = inSelectedScope && !duplicate && !facebookProfile/);assert.doesNotMatch(s,/if\(!localityRelevant\|\|facebookProfile\)/);});


test('verified additional locality entry points are configured for Flatli, Lookmove, WGZimmer and e-domizil',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));assert.ok(c.sources.find(s=>s.id==='flatli').searchUrlTemplatesByLocality.chur.includes('https://flatli.ch/de/mieten/chur'));assert.ok(c.sources.find(s=>s.id==='lookmove_portal').searchUrlTemplatesByLocality.chur.includes('https://www.lookmove.ch/de/immobilien/mieten/wohnung-haus%2C3/chur%2C200719'));assert.ok(c.sources.find(s=>s.id==='wgzimmer').searchUrlTemplatesByLocality.chur.includes('https://wg27.wgzimmer.ch/wg-zimmer/chur.html'));assert.ok(c.sources.find(s=>s.id==='edomizil').searchUrlTemplatesByLocality.tschiertschen.includes('https://www.e-domizil.ch/ferienhaeuser/ch/chur-und-umgebung/tschiertschen/1375/1043412/'));});


test('discovery stage records each candidate source method, including merged duplicates',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/discoveryMethods:source\.discoveryMethods\|\|\[source\.discoveryMethod\|\|provider\]/);assert.match(s,/discoveryMethods\)\?\(lead as any\)\.discoveryMethods\.join\('\+'\):String\(\(lead as any\)\.discoveryMethod\|\|provider\)/);assert.match(s,/serperCandidateSources\.push/);});


test('locality URL ranking includes configured Chur and Tschiertschen postcodes',()=>{const s=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');assert.match(s,/chur:\['7000','7001'\],tschiertschen:\['7064'\]/);assert.match(s,/postcodes\.some\(postcode=>text\.includes\(postcode\)\)/);});


test('Jina fallback explicitly excludes login and challenge/access-gate pages',()=>{const s=readFileSync(new URL('../server/immogr/page-fetcher.ts',import.meta.url),'utf8');assert.match(s,/looksLikeAccessGate/);assert.match(s,/captcha\|recaptcha\|hcaptcha\|turnstile/);assert.match(s,/sparseClientRenderedHtml\(html\)&&!looksLikeAccessGate\(html\)/);});
