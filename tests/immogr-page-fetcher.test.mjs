import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchImmoGRPage } from '../server/immogr/page-fetcher.ts';
import { parseImmoGRHtml } from '../server/immogr/page-parser.ts';

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
test('page fetcher retrieves bounded HTML and fingerprints it', async () => {
  const result = await fetchImmoGRPage('https://example.com/listing', { respectRobots: false,
    lookupImpl: publicLookup,
    fetchImpl: async () => new Response('<html><body>Apartment</body></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }),
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.page.statusCode, 200);
    assert.match(result.page.contentFingerprint, /^[a-f0-9]{64}$/);
    assert.equal(result.page.bytes > 0, true);
  }
});
test('page fetcher rejects private and mixed public/private DNS answers', async () => {
  const fetchImpl = async () => { throw new Error('must not fetch'); };
  const privateResult = await fetchImmoGRPage('https://example.com/', { respectRobots: false, lookupImpl: async () => [{ address: '127.0.0.1', family: 4 }], fetchImpl });
  assert.equal(privateResult.ok, false);
  const mixedResult = await fetchImmoGRPage('https://example.com/', { respectRobots: false, lookupImpl: async () => [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.2', family: 4 }], fetchImpl });
  assert.equal(mixedResult.ok, false);
});
test('page fetcher follows only bounded redirects and revalidates the destination', async () => {
  const hosts = [];
  const result = await fetchImmoGRPage('https://example.com/start', { respectRobots: false,
    lookupImpl: async (host) => { hosts.push(host); return publicLookup(); },
    fetchImpl: async (url) => String(url).endsWith('/start')
      ? new Response('', { status: 302, headers: { location: 'https://example.com/detail' } })
      : new Response('<html><body>Detail</body></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(hosts, ['example.com', 'example.com']);
  if (result.ok) assert.equal(result.page.redirectCount, 1);
});
test('page fetcher rejects cross-domain redirects before requesting the destination', async () => {
  const requested = [];
  const result = await fetchImmoGRPage('https://example.com/start', { respectRobots: false,
    allowedHosts: ['example.com'],
    lookupImpl: publicLookup,
    fetchImpl: async (url) => {
      requested.push(String(url));
      return new Response('', { status: 302, headers: { location: 'https://other.example/detail' } });
    },
  });
  assert.equal(result.ok, false);
  assert.deepEqual(requested, ['https://example.com/start']);
});

test('page fetcher rejects oversized HTML and returns bounded PDF bytes for extraction', async () => {
  const big = await fetchImmoGRPage('https://example.com/', { respectRobots: false,
    lookupImpl: publicLookup, maxBytes: 16384,
    fetchImpl: async () => new Response('x'.repeat(17000), { status: 200, headers: { 'content-type': 'text/html' } }),
  });
  assert.equal(big.ok, false);
  const pdf = await fetchImmoGRPage('https://example.com/brochure.pdf', { respectRobots: false,
    lookupImpl: publicLookup,
    fetchImpl: async () => new Response(new Uint8Array([37,80,68,70,45,49,46,52]), { status: 200, headers: { 'content-type': 'application/pdf' } }),
  });
  assert.equal(pdf.ok, true);
  if (pdf.ok) { assert.equal(pdf.page.contentType, 'application/pdf'); assert.deepEqual(Array.from(pdf.page.rawBytes || []), [37,80,68,70,45,49,46,52]); }
});
test('HTML parser extracts text, canonical URL, links, description and JSON-LD', () => {
  const html = `<html><head><title>Chalet &amp; Apartment</title><meta name="description" content="Nice home"><link rel="canonical" href="/detail"></head><body><h1>Wohnung CHF 1'800 pro Monat</h1><a href="/detail">View listing</a><script type="application/ld+json">{"@type":"Offer","price":1800}</script><script>ignoreMe()</script></body></html>`;
  const parsed = parseImmoGRHtml(html, 'https://example.com/search');
  assert.equal(parsed.title, 'Chalet & Apartment');
  assert.equal(parsed.description, 'Nice home');
  assert.equal(parsed.canonicalUrl, 'https://example.com/detail');
  assert.match(parsed.text, /CHF 1'800/);
  assert.equal(parsed.links[0].url, 'https://example.com/detail');
  assert.equal(parsed.jsonLd.length, 1);
});

test('HTML parser extracts Open Graph metadata and microdata evidence quotes',()=>{
 const html='<html><head><meta property="og:title" content="Appartement à Chur"><meta property="og:description" content="Private rental"><meta property="product:price:amount" content="1850"><meta property="product:price:currency" content="CHF"></head><body><div itemscope itemtype="https://schema.org/Apartment"><span itemprop="name">2.5 Zimmer Wohnung in Chur</span><span itemprop="addressLocality">Chur</span><meta itemprop="price" content="1850"><meta itemprop="priceCurrency" content="CHF"><meta itemprop="unitText" content="month"><time itemprop="availabilityStarts" datetime="2026-12-01"></time><span itemprop="numberOfRooms">2.5</span><span itemprop="floorSize">64 m²</span><p>von privat. Kontaktformular.</p></div></body></html>';
 const parsed=parseImmoGRHtml(html,'https://flatfox.ch/listing/123');
 assert.equal(parsed.title,'Appartement à Chur'); assert.equal(parsed.description,'Private rental');
 assert.ok(parsed.metadata.some((item)=>item.property==='product:price:amount'));
 assert.ok(parsed.microdata.some((item)=>item.property==='@type'&&item.value.includes('Apartment')));
 assert.ok(parsed.microdata.some((item)=>item.property==='addressLocality'&&item.value==='Chur'));
 assert.ok(parsed.microdata.some((item)=>item.property==='priceCurrency'&&item.value==='CHF'));
 const appState=parseImmoGRHtml('<html><head><script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"listing":{"@type":"Apartment","name":"Wohnung in Chur"}}}}</script></head><body>Listing</body></html>','https://flatfox.ch/');
 assert.ok(appState.jsonLd.some((item)=>item.props));
});
test('page fetcher blocks non-global IPv6 destinations and permits global unicast',async()=>{
 const fetchImpl=async()=>{throw new Error('must not fetch reserved IPv6');};
 for(const address of ['2001:db8::1','ff02::1','2002:c000:0201::1','fd00::1']){
  const result=await fetchImmoGRPage('https://example.com/',{respectRobots:false,lookupImpl:async()=>[{address,family:6}],fetchImpl});
  assert.equal(result.ok,false,address);
 }
 const publicResult=await fetchImmoGRPage('https://example.com/',{respectRobots:false,lookupImpl:async()=>[{address:'2606:4700:4700::1111',family:6}],fetchImpl:async()=>new Response('<html><body>public</body></html>',{status:200,headers:{'content-type':'text/html'}})});
 assert.equal(publicResult.ok,true);
});
test('page fetcher honors robots.txt disallow and allow precedence',async()=>{
 const deniedRequests=[];
 const denied=await fetchImmoGRPage('https://robots-deny.example/private/listing',{lookupImpl:publicLookup,fetchImpl:async(url)=>{deniedRequests.push(String(url));return new Response('User-agent: *\nDisallow: /private\n',{status:200,headers:{'content-type':'text/plain'}});}});
 assert.equal(denied.ok,false); if(!denied.ok)assert.equal(denied.code,'robots_disallowed');
 assert.deepEqual(deniedRequests,['https://robots-deny.example/robots.txt']);
 const allowedRequests=[];
 const allowed=await fetchImmoGRPage('https://robots-allow.example/private/public/listing',{lookupImpl:publicLookup,fetchImpl:async(url)=>{const value=String(url);allowedRequests.push(value);if(value.endsWith('/robots.txt'))return new Response('User-agent: *\nDisallow: /private\nAllow: /private/public\n',{status:200,headers:{'content-type':'text/plain'}});return new Response('<html><body>Public listing page</body></html>',{status:200,headers:{'content-type':'text/html'}});}});
 assert.equal(allowed.ok,true);
 assert.deepEqual(allowedRequests,['https://robots-allow.example/robots.txt','https://robots-allow.example/private/public/listing']);
});
test('page fetcher fails closed when robots.txt is access denied',async()=>{
 const result=await fetchImmoGRPage('https://robots-denied.example/listing',{lookupImpl:publicLookup,fetchImpl:async()=>new Response('Forbidden',{status:403,headers:{'content-type':'text/plain'}})});
 assert.equal(result.ok,false); if(!result.ok)assert.equal(result.code,'robots_access_denied');
});

test('page fetcher rejects deprecated special-purpose IPv4 relay addresses',async()=>{
 const result=await fetchImmoGRPage('https://example.com/',{respectRobots:false,lookupImpl:async()=>[{address:'192.88.99.1',family:4}],fetchImpl:async()=>{throw new Error('must not fetch special-purpose IPv4');}});
 assert.equal(result.ok,false);
});


test('page fetcher cancels in-flight page requests when the source deadline aborts', async () => {
  const controller = new AbortController();
  const requested = [];
  const pendingFetch = (_url, options) => new Promise((_resolve, reject) => {
    requested.push(true);
    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });
  const pending = fetchImmoGRPage('https://example.com/slow', {
    respectRobots: false, signal: controller.signal, lookupImpl: publicLookup, fetchImpl: pendingFetch,
  });
  setTimeout(() => controller.abort(), 10);
  const result = await pending;
  assert.equal(requested.length, 1);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'timeout');
});


test('page fetcher rejects HTTP 202 instead of treating a search challenge as retrieved content', async () => {
  const result=await fetchImmoGRPage('https://example.com/search?q=rentals',{respectRobots:false,lookupImpl:publicLookup,fetchImpl:async()=>new Response('<html><body>challenge</body></html>',{status:202,headers:{'content-type':'text/html'}})});
  assert.equal(result.ok,false);
  if(!result.ok){assert.equal(result.code,'async_or_challenge_response');assert.equal(result.statusCode,202);}
});

test('page fetcher rejects CAPTCHA and access-gate HTML returned with HTTP 200', async () => {
  const result=await fetchImmoGRPage('https://example.com/listing',{respectRobots:false,lookupImpl:publicLookup,fetchImpl:async()=>new Response('<html><body>Verify you are human CAPTCHA</body></html>',{status:200,headers:{'content-type':'text/html'}})});
  assert.equal(result.ok,false);
  if(!result.ok)assert.equal(result.code,'challenge_or_access_gate');
});


test('robots cache stays bounded and evicts least-recently-used origins', async () => {
  const robotsHits = new Map();
  const fetchImpl = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.pathname === '/robots.txt') {
      robotsHits.set(parsed.hostname, (robotsHits.get(parsed.hostname) || 0) + 1);
      return new Response('', { status: 404 });
    }
    return new Response('<html><body>Public listing</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const fetchHost = (index) => fetchImmoGRPage('https://robots-cache-' + index + '.example/listing', { lookupImpl: publicLookup, fetchImpl });
  for (let index = 0; index < 128; index += 1) assert.equal((await fetchHost(index)).ok, true);
  assert.equal((await fetchHost(0)).ok, true);
  assert.equal((await fetchHost(128)).ok, true);
  assert.equal((await fetchHost(0)).ok, true);
  assert.equal(robotsHits.get('robots-cache-0.example'), 1);
  assert.equal((await fetchHost(1)).ok, true);
  assert.equal(robotsHits.get('robots-cache-1.example'), 2);
});
