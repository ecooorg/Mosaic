import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractImmoGRDeterministicCandidates, extractImmoGRDetailLinks, isImmoGRCatalogPageUrl, resolveImmoGRSourceAdapter } from '../server/immogr/deterministic-extractor.ts';
import { normalizeImmoGRListingAnalysis } from '../server/immogr/listing-analysis.ts';

const localities = [{id:'chur',name:'Chur'}];
const pageUrl = 'https://flatfox.ch/listing/123';
const structuredPage = {
 title:'4.5 Zimmer Wohnung zu vermieten in Chur',
 description:'Private rental offer',
 canonicalUrl:pageUrl,
 text:"4.5 Zimmer Wohnung zu vermieten in Chur. Nettomiete CHF 1'850 pro Monat. Frei ab 1. Dezember 2026. von privat. Kontaktformular.",
 links:[],
 jsonLd:[{
  '@context':'https://schema.org','@type':'Apartment','name':'2.5 Zimmer Wohnung in Chur',
  'address':{'@type':'PostalAddress','addressLocality':'Chur'},
  'offers':{'@type':'Offer','price':'1850','priceCurrency':'CHF','priceSpecification':{'unitText':'per month'},'availabilityStarts':'2026-12-01'},
  'numberOfRooms':4.5,'floorSize':{'@type':'QuantitativeValue','value':64,'unitCode':'MTK'},
  'description':'von privat'
 }]
};
test('JSON-LD extraction qualifies a fully evidenced apartment rental without an LLM',()=>{
 const raw=extractImmoGRDeterministicCandidates({page:structuredPage,pageUrl,localities:['Chur'],allowedLinks:[]});
 assert.equal(raw.candidates.length,1);
 const pageText=[structuredPage.title,structuredPage.description,structuredPage.text,JSON.stringify(structuredPage.jsonLd)].join(' ');
 const normalized=normalizeImmoGRListingAnalysis(raw,{pageUrl,sourceHost:'flatfox.ch',pageText,category:'direct_rental',localities,allowedLinks:[]});
 const item=normalized.candidates[0];
 assert.equal(item.localityId,'chur');
 assert.equal(item.priceAmount,1850);
 assert.equal(item.pricePeriod,'month');
 assert.equal(item.rooms,4.5);
 assert.equal(item.areaSqm,64);
 assert.equal(item.rentalOffer,true);
 assert.equal(item.qualification,'qualified_candidate');
 assert.ok(item.evidence.length>=8);
 assert.equal(raw.candidates[0].extractionMethod,'structured_data');
});
test('visible-text adapter parses Swiss thousands separators and monthly price',()=>{
 const page={...structuredPage,jsonLd:[],text:"4.5 Zimmer Wohnung zu vermieten in Chur. Nettomiete CHF 1'750 pro Monat. Frei ab sofort. 4.5 Zimmer, 72 m²."};
 const raw=extractImmoGRDeterministicCandidates({page,pageUrl,localities:['Chur']});
 assert.equal(raw.candidates.length,1);
 const pageText=[page.title,page.description,page.text].join(' ');
 const result=normalizeImmoGRListingAnalysis(raw,{pageUrl,sourceHost:'flatfox.ch',pageText,category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(result.candidates[0].priceAmount,1750);
 assert.equal(result.candidates[0].qualification,'qualified_candidate',JSON.stringify(result.candidates[0]));
 assert.equal(raw.candidates[0].extractionMethod,'source_adapter');
});
test('weekly rent is never converted into monthly rent',()=>{
 const page={...structuredPage,jsonLd:[],text:'Wohnung in Chur CHF 450 pro Woche. Frei ab sofort. Von privat. Kontaktformular.'};
 const raw=extractImmoGRDeterministicCandidates({page,pageUrl,localities:['Chur']});
 const result=normalizeImmoGRListingAnalysis(raw,{pageUrl,sourceHost:'flatfox.ch',pageText:page.text,category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(result.candidates[0].pricePeriod,'week');
 assert.equal(result.candidates[0].qualification,'rejected');
});
test('seasonal chalet and weekly price do not qualify as Search Results',()=>{
 const page={...structuredPage,jsonLd:[],text:'Chalet in Chur von privat. Kontaktformular. CHF 400 pro Woche. Wochenweise buchbar im Winter.'};
 const raw={pageType:'listing_detail',pageTitle:page.title,candidates:[{title:'Chalet in Chur',url:pageUrl,locality:'Chur',propertyType:'chalet',ownerClass:'private_owner',directContact:'contact_form',priceAmount:400,currency:'CHF',pricePeriod:'week',minTermYears:null,evidence:[{field:'title',quote:'Chalet in Chur'},{field:'locality',quote:'Chalet in Chur'},{field:'propertyType',quote:'Chalet in Chur'},{field:'ownerClass',quote:'von privat'},{field:'directContact',quote:'Kontaktformular'},{field:'priceAmount',quote:'CHF 400 pro Woche'},{field:'currency',quote:'CHF 400 pro Woche'},{field:'pricePeriod',quote:'CHF 400 pro Woche'}]}]};
 const result=normalizeImmoGRListingAnalysis(raw,{pageUrl,sourceHost:'flatfox.ch',pageText:page.text,category:'private_owner_prospect',localities,allowedLinks:[]});
 assert.equal(result.candidates[0].qualification,'rejected');
});

test('search pipeline runs deterministic extraction and exposes an authenticated event stream',()=>{
 const server=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(server,/extractImmoGRDeterministicCandidates/);
 assert.match(server,/deterministicHasQualified/);
 assert.ok(server.includes('events/stream'));
 assert.match(server,/INSERT INTO immogr_events/);
 assert.match(server,/run_completed/);
 assert.ok(server.includes('directPollSources = searchableSources.map'));
 assert.ok(server.includes('const recheckSources = selectedSources;'));
 assert.doesNotMatch(server,/source\.searchMode/);
 const ui=readFileSync(new URL('../src/ImmoGR.tsx',import.meta.url),'utf8');
 assert.ok(ui.includes('no_search_adapter'));
 assert.ok(!ui.includes('Not checked yet'));
 assert.ok(ui.includes('staleRechecks'));
 assert.ok(ui.includes('Technical search details'));
 assert.ok(ui.includes('discovery_provider_result'));
 assert.ok(ui.includes('searchDiagnostics.queries'));
 assert.ok(ui.includes('searchDiagnostics.successfulModel'));
 assert.ok(ui.includes('publicIndexOnly'));
});

test('French and Italian public listings retain localized rental and price evidence',()=>{
 const french={title:'Appartement à louer à Chur',description:'',canonicalUrl:pageUrl,text:'Appartement à louer à Chur. CHF 1’750 par mois. Disponible dès maintenant. 4.5 pièces.',links:[],jsonLd:[]};
 const frenchRaw=extractImmoGRDeterministicCandidates({page:french,pageUrl,localities:['Chur']});
 const frenchResult=normalizeImmoGRListingAnalysis(frenchRaw,{pageUrl,sourceHost:'flatfox.ch',pageText:[french.title,french.text].join(' '),category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(frenchResult.candidates[0].priceAmount,1750);
 assert.equal(frenchResult.candidates[0].pricePeriod,'month');
 assert.equal(frenchResult.candidates[0].propertyType,'apartment');
 assert.equal(frenchResult.candidates[0].qualification,'qualified_candidate',JSON.stringify(frenchResult.candidates[0]));
 const italian={...french,title:'Appartamento in affitto a Chur',text:'Appartamento in affitto a Chur. CHF 1.750 al mese. Disponibile dal 1 dicembre. 4.5 locali.'};
 const italianRaw=extractImmoGRDeterministicCandidates({page:italian,pageUrl,localities:['Chur']});
 const italianResult=normalizeImmoGRListingAnalysis(italianRaw,{pageUrl,sourceHost:'flatfox.ch',pageText:[italian.title,italian.text].join(' '),category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(italianResult.candidates[0].priceAmount,1750);
 assert.equal(italianResult.candidates[0].pricePeriod,'month');
 assert.equal(italianResult.candidates[0].qualification,'qualified_candidate',JSON.stringify(italianResult.candidates[0]));
});

test('French and Italian public listings retain localized rent and private-owner evidence',()=>{
 const french={title:'Appartement à louer à Chur',description:'',canonicalUrl:pageUrl,text:'Appartement à louer à Chur. CHF 1’750 par mois. Disponible dès maintenant. 4.5 pièces.',links:[],jsonLd:[]};
 const frenchRaw=extractImmoGRDeterministicCandidates({page:french,pageUrl,localities:['Chur']});
 const frenchResult=normalizeImmoGRListingAnalysis(frenchRaw,{pageUrl,sourceHost:'flatfox.ch',pageText:[french.title,french.text].join(' '),category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(frenchResult.candidates[0].priceAmount,1750);
 assert.equal(frenchResult.candidates[0].pricePeriod,'month');
 assert.equal(frenchResult.candidates[0].propertyType,'apartment');
 assert.equal(frenchResult.candidates[0].qualification,'qualified_candidate');
 const italian={...french,title:'Appartamento in affitto a Chur',text:'Appartamento in affitto a Chur. CHF 1.750 al mese. Disponibile dal 1 dicembre. 4.5 locali.'};
 const italianRaw=extractImmoGRDeterministicCandidates({page:italian,pageUrl,localities:['Chur']});
 const italianResult=normalizeImmoGRListingAnalysis(italianRaw,{pageUrl,sourceHost:'flatfox.ch',pageText:[italian.title,italian.text].join(' '),category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(italianResult.candidates[0].priceAmount,1750);
 assert.equal(italianResult.candidates[0].pricePeriod,'month');
 assert.equal(italianResult.candidates[0].qualification,'qualified_candidate');
});
test('microdata adapter extracts a private rental from a page without JSON-LD',async()=>{
 const html='<html><head><meta property="og:title" content="Appartement à louer à Chur"><meta property="og:description" content="Private rental"><meta property="product:price:amount" content="1850"><meta property="product:price:currency" content="CHF"></head><body><div itemscope itemtype="https://schema.org/Apartment"><span itemprop="name">2.5 Zimmer Wohnung in Chur</span><span itemprop="addressLocality">Chur</span><meta itemprop="price" content="1850"><meta itemprop="priceCurrency" content="CHF"><meta itemprop="unitText" content="month"><time itemprop="availabilityStarts" datetime="2026-12-01"></time><span itemprop="numberOfRooms">4.5</span><span itemprop="floorSize">64 m²</span><p>Appartement à louer à Chur. 4.5 Zimmer.</p></div></body></html>';
 const {parseImmoGRHtml}=await import('../server/immogr/page-parser.ts');
 const page=parseImmoGRHtml(html,pageUrl);
 const raw=extractImmoGRDeterministicCandidates({page,pageUrl,localities:['Chur'],allowedLinks:[],sourceId:'flatfox',sourceHost:'flatfox.ch'});
 assert.equal(raw.candidates[0].extractionMethod,'microdata');
 const pageText=[page.title,page.description,page.text,...page.metadata.map(x=>x.quote),...page.microdata.map(x=>x.quote)].join(' ');
 const result=normalizeImmoGRListingAnalysis(raw,{pageUrl,sourceHost:'flatfox.ch',pageText,category:'direct_rental',localities,allowedLinks:[]});
 assert.equal(result.candidates[0].priceAmount,1850);
 assert.equal(result.candidates[0].currency,'CHF');
 assert.equal(result.candidates[0].qualification,'qualified_candidate');
});
test('login-gated Facebook public pages are not interpreted or bypassed',()=>{
 const page={title:'Log in to Facebook',description:'',text:'You must log in to see more on Facebook',links:[],jsonLd:[]};
 const result=extractImmoGRDeterministicCandidates({page,pageUrl:'https://www.facebook.com/marketplace/',localities:['Chur'],sourceId:'facebook_public',sourceHost:'facebook.com'});
 assert.equal(result.pageType,'login_gate'); assert.equal(result.candidates.length,0);
});
test('source adapter profiles are selected for classified, community and public-social sources',()=>{
 assert.equal(resolveImmoGRSourceAdapter('tutti','tutti.ch'),'classified_visible_text');
 assert.equal(resolveImmoGRSourceAdapter('ronorp','ronorp.ch'),'community_visible_text');
 assert.equal(resolveImmoGRSourceAdapter('facebook_public','facebook.com'),'public_social_only');
});
test('pipeline keeps deterministic extraction and live event journal contracts',()=>{
 const server=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 assert.match(server,/extractImmoGRDeterministicCandidates/);
 assert.match(server,/deterministicNeedsInterpretation/);
 assert.ok(server.includes('events/stream'));
 assert.match(server,/INSERT INTO immogr_events/);
 assert.match(server,/run_completed/);
});

test('French and Italian room-count labels are extracted deterministically',()=>{
 const samples=[
  {title:'Appartement à Chur',text:'Appartement à Chur. 2.5 pièces. CHF 1’750 par mois.',rooms:2.5},
  {title:'Appartamento a Chur',text:'Appartamento a Chur. 3 locali. CHF 1.750 al mese.',rooms:3}
 ];
 for(const sample of samples){
  const page={title:sample.title,description:'',canonicalUrl:pageUrl,text:sample.text,links:[],jsonLd:[]};
  const result=extractImmoGRDeterministicCandidates({page,pageUrl,localities:['Chur']});
  assert.equal(result.candidates[0].rooms,sample.rooms);
 }
});

test('catalog expansion returns only same-host detail URLs matching the selected locality',()=>{
 const page={title:'Apartment for rent in Chur | flatli.ch',description:'Find apartments for rent in Chur',text:'Apartment for rent in Chur',links:[
  {text:'Calvenweg 4, 7000 Chur',url:'https://flatli.ch/en/listing/flatfox-86588799/calvenweg-4-chur?utm_source=search'},
  {text:'Calandastrasse 62B, 7000 Chur',url:'https://flatli.ch/en/listing/flatfox-86584521/calandastrasse-62b-chur'},
  {text:'Apartments for rent in Chur',url:'https://flatli.ch/en/rent/chur'},
  {text:'Apartment in Davos',url:'https://flatli.ch/en/listing/flatfox-12345678/davos'},
  {text:'Calvenweg 4, 7000 Chur',url:'https://other.example/en/listing/12345678/chur'}
 ]};
 const links=extractImmoGRDetailLinks({page,pageUrl:'https://flatli.ch/en/rent/chur',sourceHost:'flatli.ch',localities:['Chur']});
 assert.equal(links.length,2);
 assert.equal(links[0].url,'https://flatli.ch/en/listing/flatfox-86588799/calvenweg-4-chur');
 assert.equal(links[1].title,'Calandastrasse 62B, 7000 Chur');
 assert.equal(isImmoGRCatalogPageUrl('https://flatli.ch/en/rent/chur'),true);
 assert.equal(isImmoGRCatalogPageUrl('https://flatli.ch/en/listing/flatfox-86588799/calvenweg-4-chur'),false);
});

test('RealAdvisor locality catalogue links expand into same-host individual rental detail pages',()=>{
 const page={title:'Wohnung mieten in Tschiertschen (7064) | RealAdvisor',description:'Wohnung mieten in Tschiertschen',text:'Wohnung mieten in Tschiertschen',links:[
  {text:'4.5 Zimmer Wohnung, 7064 Tschiertschen',url:'https://realadvisor.ch/de/mieten/wohnung/4-5-zimmer-7064-tschiertschen-ABCD-1234'},
  {text:'3.5 Zimmer Wohnung, 7000 Chur',url:'https://realadvisor.ch/de/mieten/wohnung/35-zimmer-7000-chur-EFGH-5678'},
  {text:'Wohnungen mieten',url:'https://realadvisor.ch/de/mieten/7064-tschiertschen/wohnung'},
  {text:'4.5 Zimmer, Tschiertschen',url:'https://other.example/de/mieten/wohnung/45-zimmer-7064-tschiertschen'}
 ]};
 const links=extractImmoGRDetailLinks({page,pageUrl:'https://realadvisor.ch/de/mieten/7064-tschiertschen/wohnung',sourceHost:'realadvisor.ch',localities:['Tschiertschen']});
 assert.equal(links.length,2);
 assert.equal(links[0].url,'https://realadvisor.ch/de/mieten/wohnung/4-5-zimmer-7064-tschiertschen-ABCD-1234');
 assert.equal(links[1].url,'https://realadvisor.ch/de/mieten/wohnung/35-zimmer-7000-chur-EFGH-5678');
});

test('catalog link expansion rejects pages without rental context',()=>{
 const page={title:'Buy properties',description:'Properties for sale',text:'Buy properties in Chur',links:[{text:'Apartment in Chur',url:'https://flatli.ch/en/listing/flatfox-12345678/chur'}]};
 assert.deepEqual(extractImmoGRDetailLinks({page,pageUrl:'https://flatli.ch/en/buy/chur',sourceHost:'flatli.ch',localities:['Chur']}),[]);
});

test('publication date extraction prefers explicit listing publication metadata', async () => {
  const { extractImmoGRPublicationDate } = await import('../server/immogr/page-parser.ts');
  assert.equal(extractImmoGRPublicationDate({
    title: 'Flat', description: '', canonicalUrl: null, text: '', links: [],
    metadata: [{ property: 'article:published_time', value: '2026-11-20T09:30:00+01:00', quote: '' }],
    microdata: [], jsonLd: [{ '@type': 'Apartment', datePosted: '2026-11-19' }]
  }), '2026-11-20T08:30:00.000Z');
  assert.equal(extractImmoGRPublicationDate({
    title: 'Flat', description: '', canonicalUrl: null, text: '', links: [],
    metadata: [], microdata: [], jsonLd: [{ dateModified: '2026-11-29T00:00:00Z' }]
  }), null);
});


test('Chur Tourismus Tschiertschen catalogue expands individual UKV accommodation detail pages',()=>{
 const page={title:'Unterkünfte in Tschiertschen',description:'Ferienwohnungen und Ferienhäuser in Tschiertschen',text:'Unterkünfte in Tschiertschen 7064',links:[
  {text:'Ferienwohnung Bazar',url:'https://shop.churtourismus.ch/Tschiertschen/ukv/house/TDS00020012336911262'},
  {text:'Ferienhaus Streja',url:'https://shop.churtourismus.ch/Tschiertschen/ukv/house/TDS00020012431349479'},
  {text:'Other locality',url:'https://shop.churtourismus.ch/Davos/ukv/house/TDS00020012336911262'},
  {text:'Catalogue',url:'https://shop.churtourismus.ch/Tschiertschen/ukv'},
  {text:'Page 2',url:'https://shop.churtourismus.ch/Tschiertschen/ukv/result/?page=2'}
 ]};
 const links=extractImmoGRDetailLinks({page,pageUrl:'https://shop.churtourismus.ch/Tschiertschen/ukv',sourceHost:'shop.churtourismus.ch',localities:['Tschiertschen']});
 assert.equal(links.length,2);
 assert.equal(links[0].url,'https://shop.churtourismus.ch/Tschiertschen/ukv/house/TDS00020012336911262');
 assert.equal(isImmoGRCatalogPageUrl('https://shop.churtourismus.ch/Tschiertschen/ukv'),true);
 assert.equal(isImmoGRCatalogPageUrl('https://shop.churtourismus.ch/Tschiertschen/ukv/result/?page=2'),true);
 assert.equal(isImmoGRCatalogPageUrl(links[0].url),false);
});
