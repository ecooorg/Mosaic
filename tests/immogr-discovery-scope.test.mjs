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


test('KeepAlive pings the dedicated public liveness endpoint only',()=>{const keep=readFileSync(new URL('../server/keepAlive.ts',import.meta.url),'utf8');const routes=readFileSync(new URL('../server/healthRoutes.ts',import.meta.url),'utf8');assert.match(keep,/request\('\/health', 'api', home, budget\.signal\)/);assert.match(routes,/app\.get\('\/health'/);assert.doesNotMatch(keep,/onScheduledVisit/);});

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

test('configured locality search routes stay on the registered HTTPS source host',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));for(const source of c.sources){for(const url of [...(source.searchUrlTemplates||[]),...Object.values(source.searchUrlTemplatesByLocality||{}).flat()]){const parsed=new URL(url.replaceAll('{slug}','tschiertschen'));const home=new URL(source.homepageUrl);const host=home.hostname.toLowerCase().replace(/^www\./,'');const candidate=parsed.hostname.toLowerCase().replace(/^www\./,'');assert.equal(parsed.protocol,'https:',source.id);assert.ok(candidate===host||candidate.endsWith('.'+host),source.id+' '+url);}}});


test('verified regional and locality search routes are configured for the observed Swiss portals',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));const expected={ferienhausmiete:'https://www.ferienhausmiete.de/ferienwohnung-ferienhaus-urlaub/tschiertschen/r21673',flatfox:'https://flatfox.ch/c/de/wohnung-mieten/',tutti:'https://www.tutti.ch/de/immobilien',anibis:'https://www.anibis.ch/de/immobilien',immobilier:'https://www.immobilier.ch/de/mieten/wohnung-haus/graubunden/seite-1'};for(const [id,url] of Object.entries(expected)){const source=c.sources.find(s=>s.id===id);assert.ok(source);assert.ok((source.searchUrlTemplates||[]).includes(url)||Object.values(source.searchUrlTemplatesByLocality||{}).flat().includes(url),id);}});


test('Flatradar starts from its dedicated search route, not its marketing homepage',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));assert.ok(c.sources.find(s=>s.id==='flatradar_ch').searchUrlTemplates.includes('https://flatradar.ch/en/search'));});


test('verified additional locality entry points are configured for Flatli, Lookmove, WGZimmer and e-domizil',()=>{const c=JSON.parse(readFileSync(new URL('../config/immogr/sources.json',import.meta.url),'utf8'));assert.ok(c.sources.find(s=>s.id==='flatli').searchUrlTemplatesByLocality.chur.includes('https://flatli.ch/de/mieten/chur'));assert.ok(c.sources.find(s=>s.id==='lookmove_portal').searchUrlTemplatesByLocality.chur.includes('https://www.lookmove.ch/de/immobilien/mieten/wohnung-haus%2C3/chur%2C200719'));assert.ok(c.sources.find(s=>s.id==='wgzimmer').searchUrlTemplatesByLocality.chur.includes('https://wg27.wgzimmer.ch/wg-zimmer/chur.html'));assert.ok(c.sources.find(s=>s.id==='edomizil').searchUrlTemplatesByLocality.tschiertschen.includes('https://www.e-domizil.ch/ferienhaeuser/ch/chur-und-umgebung/tschiertschen/1375/1043412/'));});


test('Jina fallback explicitly excludes login and challenge/access-gate pages',()=>{const s=readFileSync(new URL('../server/immogr/page-fetcher.ts',import.meta.url),'utf8');assert.match(s,/looksLikeAccessGate/);assert.match(s,/captcha\|recaptcha\|hcaptcha\|turnstile/);assert.match(s,/sparseClientRenderedHtml\(html\)&&!looksLikeAccessGate\(html\)/);});
