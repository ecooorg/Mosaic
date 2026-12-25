import { createHash, randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { getDocumentProxy, extractText, extractLinks } from 'unpdf';
import { extractPrintedDocument, discoverLocalWebGraph, discoverCommonCrawlCaptures, fetchCommonCrawlWarcRecord, discoverSwissArchiveRecords, runSixStageSourcePipeline } from './source-intelligence.ts';
import { readManualUploadDocuments } from './manual-upload-index.ts';
import { IMMOGR_LOCALITIES } from './localities.ts';
import { preserveAllPropertyCards, isAggregateCatalogueRecord, hasNonResidentialBuildingContext, isBuildingLevelCandidate, normalizeReviewStrings, renderCanonicalPropertyCardsHtml, ownerRemovedIds } from './canonical-registry.ts';
import { ARCHIVE_LOCALITIES, ARCHIVE_LOCALITY_IDS, archivePeriodForLocality, hasLocalitySignal, inferLocalityFromText } from './archive-locality-config.ts';
export { hasLocalitySignal } from './archive-locality-config.ts';

const PRIVATE_CI_LOGS = process.env.GITHUB_ACTIONS === 'true';
if (PRIVATE_CI_LOGS) {
  const originalInfo = console.info.bind(console);
  const originalWarn = console.warn.bind(console);
  const originalError = console.error.bind(console);
  console.info = (...args: unknown[]) => {
    const label = String(args[0] || '');
    if (label === '[ImmoGRDiagnostics]') {
      try {
        const event = JSON.parse(String(args[1] || '{}'));
        originalInfo(label, JSON.stringify({
          schemaVersion: event.schemaVersion,
          module: event.module,
          event: event.event,
          status: event.status,
          processed: event.processed,
          captured: event.captured,
          errors: event.errors,
          durationMs: event.durationMs,
          localityCount: event.localityCount,
          sourceCount: event.sourceCount,
          documentCount: event.documentCount,
          treeEntries: event.treeEntries,
          selectedCount: Array.isArray(event.selectedLocalities) ? event.selectedLocalities.length : undefined,
        }));
      } catch {
        originalInfo(label, 'private event details withheld');
      }
    } else if (label.startsWith('[ImmoGR')) {
      originalInfo(label, 'private event details withheld');
    }
  };
  console.warn = (..._args: unknown[]) => originalWarn('[ImmoGR] warning; private details withheld');
  console.error = (..._args: unknown[]) => originalError('[ImmoGR] error; private details withheld');
}


const API = 'https://api.github.com/repos';
const REPOSITORY = process.env.IMMOGR_GITHUB_REPOSITORY || 'ecooorg/Mosaic-data';
const TOKEN = process.env.IMMOGR_GITHUB_TOKEN || '';
const INVENTORY_PATH = 'data/immogr/archive/source-inventory-4localities.json';
const BUDGET_PATH = 'data/immogr/archive/storage-budget.json';
const QUEUE_SUMMARY_PATH = 'data/immogr/archive/queue-summary.json';
const MANUAL_DOWNLOAD_QUEUE_PATH = 'data/immogr/archive/manual-download-queue.json';
const LOCALITIES = ARCHIVE_LOCALITY_IDS;
const MAX_RESPONSE_BYTES = 15 * 1024 * 1024;
const MAX_TEXT_CHARS = 100_000;
const MAX_UNLICENSED_EXTRACT_CHARS = MAX_TEXT_CHARS; // Owner-directed personal archive; original binary rights gate remains in force
const ARCHIVE_BATCH_SIZE = 5;
const ARCHIVE_BATCH_BUDGET_MS = 240_000;
const MAX_PDF_PAGES = 250;
const MAX_TOTAL_BYTES = 500_000_000;
const ARCHIVE_SOURCE_FAMILIES = [
  ['historical_accommodation_catalogues','Historical accommodation catalogues and brochures',1],
  ['municipal_and_tourism_archives','Municipal and tourist-office archives',1],
  ['public_documents_and_maps','Public PDFs, municipal documents and address records',1],
  ['historical_newspapers_and_classifieds','Historical newspapers and local classifieds',2],
  ['owner_websites','Individual owner and landlord websites',2],
  ['wayback_snapshots','Internet Archive Wayback snapshots',2],
  ['wayback_discovery','Wayback CDX discovery leads',2],
  ['common_crawl','Common Crawl archived captures',3],
  ['local_associations_and_directories','Local associations and public directories',3],
  ['current_tourism_catalogues','Current tourism accommodation catalogues',4],
  ['supporting_property_sources','Supporting property and intermediary sources',5],
  ['owner_supplied_public_exports','Owner-supplied permitted public-source exports',5],
  ['e_periodica_discovery','E-Periodica journal archive discovery',2],
  ['swisscollections_bibliographic_discovery','SwissCollections bibliographic catalogue discovery',2],
  ['openalex_discovery','OpenAlex scholarly catalogue discovery',3],
  ['commons_image_discovery','Wikimedia Commons image catalogue discovery',4],
  ['wikipedia_discovery','Wikipedia locality reference discovery',4],
  ['wikidata_discovery','Wikidata locality entity discovery',4],
  ['memobase_audiovisual_discovery','Memobase audiovisual catalogue discovery',3],
  ['google_books_discovery','Google Books catalogue discovery',4],
  ['historical_photo_catalogue','Historical photo catalogues',3],
  ['e_manuscripta_discovery','e-manuscripta manuscript archive discovery',3],
  ['e_rara_discovery','e-rara digital books archive discovery',3],
  ['swiss_newspapers_discovery','Swiss newspaper archive discovery',2],
  ['internet_archive_discovery','Internet Archive catalogue discovery',2],
  ['porta_cultura_discovery','Porta Cultura archive discovery',2],
  ['graubunden_open_data_discovery','Graubünden open-data discovery',2]
] as const;
let batchInFlight = false;
let propertyProcessingInFlight = false;
let githubRateLimitUntil = 0;
const blobTextCache = new Map<string,string>();
let blobTextCacheBytes = 0;
const MAX_BLOB_CACHE_BYTES = 8 * 1024 * 1024;
const MAX_BLOB_CACHE_ENTRY_BYTES = 256 * 1024;
const MAX_BLOB_CACHE_ENTRIES = 64;
function cacheBlobText(sha:string, content:string):void {
  const bytes=Buffer.byteLength(content,'utf8');
  if(bytes>MAX_BLOB_CACHE_ENTRY_BYTES)return;
  const previous=blobTextCache.get(sha);
  if(previous!==undefined){blobTextCacheBytes-=Buffer.byteLength(previous,'utf8');blobTextCache.delete(sha);}
  while(blobTextCache.size>=MAX_BLOB_CACHE_ENTRIES||blobTextCacheBytes+bytes>MAX_BLOB_CACHE_BYTES){
    const oldest=blobTextCache.keys().next().value as string|undefined;
    if(!oldest)break;
    const value=blobTextCache.get(oldest);
    if(value!==undefined)blobTextCacheBytes-=Buffer.byteLength(value,'utf8');
    blobTextCache.delete(oldest);
  }
  blobTextCache.set(sha,content);
  blobTextCacheBytes+=bytes;
}

type Lead = { recordId:string; locality:string; family:string; title:string; url:string; period?:string; discoveryStatus?:string; fullCaptureStatus?:string; rightsReview?:string; attempts?:number; [key:string]:unknown };
export function mayStoreArchiveOriginal(rightsReview:string|undefined):boolean {
  const value=String(rightsReview||'').toLowerCase().replace(/[–—_]/g,'-');
  const restricted=value.includes('non-commercial')||value.includes('non commercial')||value.includes('noncommercial')||value.includes('no-derivatives')||value.includes('no derivatives')||value.includes('noderivatives')||value.includes('internal')||value.includes('restricted')||value.includes('permission required')||value.includes('all rights reserved')||value.includes('by-nc')||value.includes('by-nd')||value.includes('by-sa-nc')||value.includes('by-sa-nd');
  if(restricted)return false;
  return value.includes('public domain')||value.includes('cc0')||value.includes('creative commons attribution')||value.includes('cc by')||value.includes('cc-by')||value.includes('open government data');
}
function updateByteLength(value:any):number {return typeof value==='string'?Buffer.byteLength(value,'utf8'):Buffer.from(String(value?.base64||''),'base64').byteLength;}
export function classifyArchiveCaptureFailure(error:string):{permanent:boolean;failureClass:string} {
  const value=String(error||'');
  if(/SOURCE_HTTP_(401|403|404|410)|ACCESS_CHALLENGE|CROSS_HOST_REDIRECT_BLOCKED|URL_PRIVATE_HOST/.test(value))return {permanent:true,failureClass:'access_restricted_or_not_found'};
  if(/SOURCE_TOO_LARGE/.test(value))return {permanent:true,failureClass:'response_size_limit'};
  return {permanent:false,failureClass:'transient'};
}
export function archiveLocalityPriority(id:string):number { const i=LOCALITIES.indexOf(id); return i<0?999:i; }
export function selectNextArchiveLead(records:Lead[],cursorLocality?:string,skipUrls:string[]=[],requestedLocalityId?:string):Lead|null {
  if(requestedLocalityId){return records.find(x=>x.locality===requestedLocalityId&&!skipUrls.includes(String(x.url||''))&&(x.fullCaptureStatus==='pending'||!x.fullCaptureStatus))||null;}
  const start=LOCALITIES.indexOf(cursorLocality as typeof LOCALITIES[number]);
  for(let offset=1;offset<=LOCALITIES.length;offset++){
    const locality=LOCALITIES[(Math.max(-1,start)+offset)%LOCALITIES.length];
    const lead=records.find(x=>x.locality===locality && !skipUrls.includes(String(x.url||'')) && (x.fullCaptureStatus==='pending' || !x.fullCaptureStatus));
    if(lead)return lead;
  }
  return null;
}
export function stableArchiveId(url:string):string { return 'src-'+createHash('sha256').update(url).digest('hex').slice(0,16); }
export function queueScannedPdfOcrBackfill(records:Lead[],now:string):number {
  let queued=0;
  for(const lead of records){
    const reason=String(lead.captureReason||lead.manualReviewReason||'');
    if(lead.fullCaptureStatus!=='manual_review'||lead.ocrBackfillQueuedAt||!/PDF_NO_SELECTABLE_TEXT_OCR_REQUIRED/i.test(reason)||!/\.pdf(?:$|[?#])/i.test(String(lead.url||'')))continue;
    lead.fullCaptureStatus='pending';lead.discoveryStatus='metadata_lead';lead.ocrBackfillQueuedAt=now;lead.ocrBackfillReason='one_time_scanned_pdf_ocr_backfill';queued++;
  }
  return queued;
}

export function isArchiveJunkTitle(value:string):boolean {
  const text=String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  return ['deutsch','francais','english','italiano','rumantsch','romansh','request rejected','access denied','403 forbidden','404 not found','page not found','skip to content','weiter zur navigation','zur navigation','navigation uberspringen','iiif','iiif manifest','image manifest'].includes(text)||
    /^error(?:\s+\d+)?$/.test(text)||/^zeige\s+\d+\s+mehr$/.test(text)||
    text.includes('les cahiers des musees de motiers')||text.includes('vayson de pradenne');
}
function archiveUrlEvidence(value:any):string {
  const raw=String(value||'').trim();
  try { const url=new URL(raw); return url.hostname+' '+url.pathname; } catch { return raw; }
}
export function isOutsideArchivePeriod(localityId:string,value:any):boolean {
  const period=archivePeriodForLocality(localityId);
  const years=String(value||'').split(/[^0-9]+/).filter(part=>part.length===4).map(Number).filter(year=>year>=1900&&year<=2099);
  return years.length>0&&!years.some(year=>year>=period.from&&year<=period.to);
}
export function isArchiveSearchListingUrl(value:any):boolean {
  try {
    const url=new URL(String(value||''));
    const pathname=url.pathname.toLowerCase().replace(/\/$/,'');
    const params=url.searchParams;
    const apiSearch=pathname.endsWith('/api.php')&&(params.has('list')||params.has('generator')||params.get('action')==='wbsearchentities'||params.has('gsrsearch')||params.has('srsearch'));
    const catalogueSearch=pathname.endsWith('/advancedsearch.php')||(pathname.endsWith('/volumes')&&params.has('q'))||(pathname.endsWith('/works')&&params.has('search'));
    const openDataCatalogue=pathname.endsWith('/api/explore/v2.1/catalog/datasets');
    const veridianSearch=url.hostname.toLowerCase()==='www.e-newspaperarchives.ch'&&params.get('a')==='q';
    return veridianSearch||pathname.split('/').includes('search')||pathname.includes('/cdx/search/cdx')||
      (pathname.endsWith('/results')&&['lookfor','q','query'].some(key=>params.has(key)))||
      pathname.endsWith('/record/search')||apiSearch||catalogueSearch||openDataCatalogue;
  } catch { return false; }
}
export function isRelevantArchiveLead(lead:Lead):boolean {
  const locality=String(lead.locality||'');
  if(!LOCALITIES.includes(locality)||isArchiveJunkTitle(String(lead.title||''))||isArchiveSearchListingUrl(lead.url))return false;
  const evidence=[lead.title,archiveUrlEvidence(lead.url),lead.period,archiveUrlEvidence(lead.discoveredFrom)].join(' ');
  return !isOutsideArchivePeriod(locality,evidence)&&hasLocalitySignal(locality,evidence);
}
export function prepareArchiveQueue(records:Lead[]):{records:Lead[];rejectedJunk:number;rejectedIrrelevant:number;manualReviewCount:number}{
 const retained:Lead[]=[];let rejectedJunk=0;let rejectedIrrelevant=0;let manualReviewCount=0;
 for(const row of records){
  const locality=String(row.locality||'');
  if(!LOCALITIES.includes(locality)){rejectedIrrelevant++;continue;}
  if(isArchiveJunkTitle(String(row.title||''))||isArchiveSearchListingUrl(row.url)||isIrrelevantCurrentTourismSource(String(row.family||''),String(row.title||''),String(row.url||''))){rejectedJunk++;continue;}
  const evidence=[row.title,archiveUrlEvidence(row.url),row.period,archiveUrlEvidence(row.discoveredFrom)].join(' ');
  if(isOutsideArchivePeriod(locality,evidence)||!hasLocalitySignal(locality,evidence)){rejectedIrrelevant++;continue;}
  if(row.fullCaptureStatus==='manual_review')manualReviewCount++;
  retained.push(row);
 }
 return {records:retained,rejectedJunk,rejectedIrrelevant,manualReviewCount};
}

export function buildManualDownloadQueue(records:Lead[],generatedAt=new Date().toISOString()):string {
 const manual=(records||[]).filter(row=>row.fullCaptureStatus==='manual_review').map(row=>{
  const reason=String(row.manualReviewReason||row.lastError||row.captureReason||row.failureClass||'Manual review required');
  const manualDownloadRequired=!row.originalPath&&/PDF_NO_SELECTABLE_TEXT_OCR_REQUIRED|EPERIODICA_FULLTEXT_OR_OCR_REQUIRED|MANUAL_DOWNLOAD_REQUIRED/i.test(reason);
  const manualAccessCheckRequired=!row.originalPath&&/SOURCE_HTTP_403|ACCESS_CHALLENGE/i.test(reason);
  const manualActionRequired=!row.originalPath&&/AUTO_FETCH_FAILED_MANUAL_ACTION_REQUIRED/i.test(reason);
  return {locality:String(row.locality||''),title:String(row.title||''),url:String(row.url||''),sourceFamily:String(row.family||''),reason,attempts:Number(row.attempts||0),lastAttemptAt:row.lastAttemptAt||null,manualDownloadRequired,manualAccessCheckRequired,manualActionRequired,originalAlreadyArchived:Boolean(row.originalPath)};
 }).sort((a,b)=>a.locality.localeCompare(b.locality)||a.title.localeCompare(b.title));
 const candidates=manual.filter(row=>row.manualDownloadRequired);
 const accessChecks=manual.filter(row=>row.manualAccessCheckRequired);
 const actionRequired=manual.filter(row=>row.manualActionRequired);
 return JSON.stringify({schemaVersion:1,generatedAt,totalManualReview:manual.length,manualDownloadCandidates:candidates.length,manualAccessCheckCandidates:accessChecks.length,manualActionRequiredCandidates:actionRequired.length,manualReviewItems:manual},null,2)+'\n';
}

export function mayExpandArchiveQueue(records:Lead[],currentLead:Lead):boolean {
  return !records.some(row=>row!==currentLead&&(row.fullCaptureStatus==='pending'||!row.fullCaptureStatus)&&isRelevantArchiveLead(row));
}
export function shouldExpandArchiveChildren(records:Lead[],currentLead:Lead):boolean {
  if(!canExpandArchiveSourceFamily(currentLead.family))return false;
  return currentLead.family==='rental_portals'||mayExpandArchiveQueue(records,currentLead);
}
export function isIrrelevantCurrentTourismSource(family:string,title:string,url=''):boolean {
  if(String(family||'')!=='current_tourism_catalogues')return false;
  const evidence=String(title||'')+' '+String(url||'');
  const residentialHint=/ferienwohnung|ferienhaus|holiday apartment|holiday home|unterkunft|accommodation|gastgeber|rental|apartment|appartement|chalet|studio|walserhaus|ukv|wohnung mieten|mietwohnung|mietobjekt|immobilien mieten|zu vermieten/i.test(evidence);
  const nonResidential=/klettern|bouldern|stadtplan|touren|museen?|museum|cultural|guided[ -]?city|day[ -]?trips?|culinary|rail[ -]?travel|newsletter|anmelden|hotels?|restaurant|caf[eé]|bar|active[ -]?offers|sports?/i.test(evidence);
  return !residentialHint||nonResidential;
}

export function isEPeriodicaBoilerplateText(value:string):boolean {
  const text=String(value||'').toLowerCase();
  if(text.length<500||text.length>3500)return false;
  const shellMarkers=['e–periodica','e-periodica','erweiterte suche','weiter zur navigation','weiter zum inhalt','zeitschrift'];
  const matches=shellMarkers.filter(marker=>text.includes(marker)).length;
  const articleEvidence=/ferienwohnung|ferienhaus|zu vermieten|mietwohnung|vermietung|apartment|appartement|publireportage|wohnungsangebot/i.test(text);
  return matches>=4&&!articleEvidence;
}

export function isArchiveJunkDocument(doc:any,localityId=''):boolean {
  const title=String(doc.title||'');
  const publisherTitle=String(doc.publisherTitle||'');
  const locality=String(localityId||doc.localityId||doc.locality||'');
  const url=doc.url||doc.sourceUrl;
  if(isArchiveJunkTitle(title)||isArchiveJunkTitle(publisherTitle)||isArchiveSearchListingUrl(url)||isIrrelevantCurrentTourismSource(String(doc.sourceFamily||doc.family||''),title,String(url||''))||(String(doc.sourceFamily||'')==='e_periodica_discovery'&&isEPeriodicaBoilerplateText(String(doc.extractedText||doc.text||''))))return true;
  const evidence=[title,publisherTitle,archiveUrlEvidence(url),doc.period,doc.sourcePeriod,doc.publishedAt,doc.extractedText].filter(Boolean).join(' ');
  if(locality&&(isOutsideArchivePeriod(locality,evidence)||!hasLocalitySignal(locality,evidence)))return true;
  return false;
}

export function extractIIIFManifest(manifest:any):{title:string;text:string;pageCount:number;links:Array<{url:string;label:string}>} {
  const metadata=Array.isArray(manifest?.metadata)?manifest.metadata:[];
  const rows=metadata.map((entry:any)=>({label:String(entry.label||''),value:Array.isArray(entry.value)?entry.value.map(String).join('; '):String(entry.value||'')})).filter((entry:any)=>entry.value);
  const title=rows.find((entry:any)=>entry.label.toLowerCase()==='title')?.value||String(manifest?.label||'IIIF archival manifest');
  const sequences=Array.isArray(manifest?.sequences)?manifest.sequences:[];
  const canvases=sequences.flatMap((sequence:any)=>Array.isArray(sequence.canvases)?sequence.canvases:[]);
  const links=canvases.flatMap((canvas:any,index:number)=>{
    const image=Array.isArray(canvas.images)?canvas.images[0]?.resource:null;
    const url=String(image?.['@id']||image?.service?.['@id']||'');
    return url?[{url,label:'Archival scan page '+(index+1)}]:[];
  }).filter((entry:any)=>/^https:\/\//i.test(entry.url)).slice(0,20);
  const text=[title,...rows.filter((entry:any)=>entry.label.toLowerCase()!=='title').map((entry:any)=>entry.label+': '+entry.value),'Scan pages: '+canvases.length].join('\n');
  return {title,text,pageCount:canvases.length,links};
}
export function decodeArchiveHtmlAttribute(value:string):string{return value.replace(/&amp;/gi,'&').replace(/&#0*38;/gi,'&').replace(/&#x0*26;/gi,'&');}
export function normalizeArchiveDiscoveredLinks(links:Array<{url:string;label:string;rightsReview?:string}>,baseUrl:string):Array<{url:string;label:string;rightsReview?:string}> {
  const seen=new Set<string>();const result:Array<{url:string;label:string;rightsReview?:string}> = [];
  let baseHost='';try{baseHost=new URL(baseUrl).hostname.toLowerCase();}catch{return result;}
  for(const link of links||[]){try{
    const target=new URL(decodeArchiveHtmlAttribute(link.url),baseUrl);target.hash='';
    if(target.hostname.toLowerCase()!==baseHost||isArchiveSearchListingUrl(target.toString()))continue;
    const url=target.toString();if(!seen.has(url)){seen.add(url);result.push({url,label:link.label||url,...(link.rightsReview?{rightsReview:link.rightsReview}:{})});}
  }catch{}}
  return result;
}
const EXPANSION_ALLOWED_FAMILIES=new Set([
  'historical_accommodation_catalogues','current_tourism_catalogues','rental_portals','local_associations_and_directories',
  'municipal_and_tourism_archives','public_documents_and_maps','historical_local_history',
  'historical_newspapers_and_classifieds','historical_municipal_documents','historical_municipal_archives',
  'historical_geography_and_topography','historical_cartography','municipal_reorganization',
  'state_archive_catalogues','built_heritage_history','newspaper_archives','periodical_archives',
  'wayback_discovery','internet_archive_discovery','e_periodica_discovery','swisscollections_bibliographic_discovery','openalex_discovery','commons_image_discovery','wikidata_discovery','memobase_audiovisual_discovery','google_books_discovery','e_manuscripta_discovery','e_rara_discovery','swiss_newspapers_discovery',
  'digitized_manuscripts','digitized_books','graubunden_open_data_discovery','hls_local_history',
  'canton_archive_catalogue','city_archive_catalogue','porta_cultura_discovery','common_crawl','historical_photo_catalogue','owner_websites'
]);
export function canExpandArchiveSourceFamily(family:string):boolean {
  return EXPANSION_ALLOWED_FAMILIES.has(String(family||''));
}
export function isSameSiteUrl(baseUrl:string,targetUrl:string):boolean {
  try { return new URL(baseUrl).hostname.toLowerCase()===new URL(targetUrl).hostname.toLowerCase(); }
  catch { return false; }
}
export function inferArchiveLinkLocality(label:string,url:string,parentLocality:string):string {
  return inferLocalityFromText(label+' '+url)||parentLocality;
}
export function extractArchiveHtml(html:string):{title:string;text:string;links:Array<{url:string;label:string}>} {
  const title=String(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,240);
  const links:Array<{url:string;label:string}>=[];
  for(const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    const label=String(m[2]||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
    if(m[1]&&label)links.push({url:decodeArchiveHtmlAttribute(m[1]),label});
  }
  const text=html.replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n\n').trim();
  return {title,text,links};
}
export function safeUrl(raw:string|URL):URL {
  const url=new URL(raw.toString());
  if(url.protocol!=='https:' || url.username || url.password) throw new Error('URL_NOT_PUBLIC_HTTPS');
  const host=url.hostname.toLowerCase().replace(/^\[|\]$/g,'');
  if(host==='localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan') || host.endsWith('.test') || (isIP(host)&&isPrivateIPAddress(host))) throw new Error('URL_PRIVATE_HOST');
  return url;
}
function isPrivateIPAddress(address:string):boolean {
  const family=isIP(address);
  if(family===4){const p=address.split('.').map(Number);return p[0]===0||p[0]===10||p[0]===127||p[0]===169&&p[1]===254||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===192&&p[1]===168||p[0]===100&&p[1]>=64&&p[1]<=127||p[0]>=224;}
  if(family===6){const a=address.toLowerCase();if(a.startsWith('::ffff:'))return isPrivateIPAddress(a.slice(7));return a==='::'||a==='::1'||a.startsWith('fe8')||a.startsWith('fe9')||a.startsWith('fea')||a.startsWith('feb')||a.startsWith('fc')||a.startsWith('fd')||a.startsWith('ff')||(!a.startsWith('2')&&!a.startsWith('3'));}
  return true;
}
async function assertPublicHost(hostname:string):Promise<void>{
  const host=hostname.toLowerCase().replace(/^\[|\]$/g,'');if(isIP(host)){if(isPrivateIPAddress(host))throw new Error('URL_PRIVATE_HOST');return;}
  const addresses=await lookup(host,{all:true,verbatim:true}).catch(()=>[] as Array<{address:string;family:number}>);
  if(!addresses.length||addresses.some(row=>isPrivateIPAddress(row.address)))throw new Error('URL_PRIVATE_HOST_OR_DNS_FAILURE');
}
function redirectAllowed(from:URL,to:URL):boolean{return from.hostname===to.hostname||from.hostname.endsWith('.'+to.hostname)||to.hostname.endsWith('.'+from.hostname)||(from.hostname==='commons.wikimedia.org'&&to.hostname==='upload.wikimedia.org');}
async function fetchPublicWithRedirects(start:URL,headers:Record<string,string>,timeoutMs:number):Promise<{response:Response;url:URL}> {
  let current=start;
  for(let hop=0;hop<=5;hop++){
    await assertPublicHost(current.hostname);
    const response=await fetch(current.toString(),{redirect:'manual',headers,signal:AbortSignal.timeout(timeoutMs)});
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');if(!location)throw new Error('REDIRECT_WITHOUT_LOCATION');
      const next=safeUrl(new URL(location,current));if(!redirectAllowed(current,next))throw new Error('CROSS_HOST_REDIRECT_BLOCKED');
      await response.body?.cancel().catch(()=>undefined);current=next;continue;
    }
    return {response,url:current};
  }
  throw new Error('TOO_MANY_REDIRECTS');
}
function isTimeoutError(error:any):boolean{const message=String(error?.message||error);return error?.name==='TimeoutError'||error?.name==='AbortError'||/aborted due to timeout|timed out/i.test(message);}
async function fetchPublicWithRetries(start:URL,headers:Record<string,string>):Promise<{response:Response;url:URL}>{
 const timeouts=[9000,18000,30000];let lastError:any;
 for(let attempt=0;attempt<timeouts.length;attempt++){try{return await fetchPublicWithRedirects(start,headers,timeouts[attempt]);}catch(error){lastError=error;if(!isTimeoutError(error)||attempt===timeouts.length-1)throw error;await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));}}
 throw lastError||new Error('SOURCE_FETCH_RETRY_EXHAUSTED');
}

async function apiRequest(path:string,method='GET',body?:unknown):Promise<any>{
  if(Date.now()<githubRateLimitUntil)throw new Error('GITHUB_RATE_LIMIT_COOLDOWN_UNTIL:'+new Date(githubRateLimitUntil).toISOString());
  for(let attempt=0;attempt<3;attempt++){
    let response:Response;try{response=await fetch(API+'/'+REPOSITORY+path,{method,headers:{Authorization:'Bearer '+TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(7000)});}catch(error){if(!isTimeoutError(error)||attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));continue;}
    if(response.ok)return response.json();
    const message=(await response.text()).slice(0,180);const rateLimited=response.status===429||(response.status===403&&(/rate limit|secondary rate|abuse/i.test(message)||response.headers.get('x-ratelimit-remaining')==='0'));
    if(rateLimited){const reset=Number(response.headers.get('x-ratelimit-reset')||0);const retryAfter=Number(response.headers.get('retry-after')||0);githubRateLimitUntil=reset>0?reset*1000+1000:Date.now()+Math.max(60_000,retryAfter*1000);console.warn('[ImmoGRArchive] GitHub API rate limit; pausing archive writes until '+new Date(githubRateLimitUntil).toISOString());throw new Error('GITHUB_RATE_LIMITED_UNTIL:'+new Date(githubRateLimitUntil).toISOString()+':'+message);}
    const retryable=response.status>=500;
    if(!retryable||attempt===2)throw new Error('GITHUB_'+method+'_'+response.status+':'+message);
    await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));
  }
  throw new Error('GITHUB_RETRY_EXHAUSTED');
}
function decodeBlob(value:any):string{return Buffer.from(String(value.content||''),'base64').toString('utf8');}
async function fetchPublicLead(lead:Lead):Promise<{status:string;title:string;text:string;contentType:string;pageCount?:number;finalUrl:string;reason?:string;textExtractionMethod?:string;ocrLanguage?:string;ocrPages?:number;ocrLayoutFallbackPages?:number[];ocrLayout?:Array<{page:number;x:number;y:number;width:number;height:number;confidence:number;text:string}>;ocrNeedsReview?:boolean;ocrError?:string;discoveredLinks?:Array<{url:string;label:string;rightsReview?:string}>;originalBase64?:string;originalSha256?:string;originalSizeBytes?:number;originalExtension?:string}>{
  const start=safeUrl(lead.url);
  const requestHeaders={'User-Agent':'ImmoGR-ArchiveCollector/1.0 (public historical source archiving)','Accept':'text/html,application/pdf,application/json;q=0.9,*/*;q=0.5','Accept-Language':'de-CH,de;q=0.9,en;q=0.7'};
  let fetched:{response:Response;url:URL};if(lead.family==='common_crawl'&&lead.warcFilename&&Number.isSafeInteger(Number(lead.warcOffset))&&Number.isSafeInteger(Number(lead.warcLength))){const warc=await fetchCommonCrawlWarcRecord({filename:String(lead.warcFilename),offset:Number(lead.warcOffset),length:Number(lead.warcLength)});fetched={response:new Response(warc.bytes,{status:200,headers:{'content-type':warc.contentType}}),url:start};}else{fetched=await fetchPublicWithRetries(start,requestHeaders);}let response=fetched.response;let final=fetched.url;
  if(response.status===403 && start.hostname.endsWith('e-manuscripta.ch')){
    const itemId=start.pathname.split('/').filter(Boolean).pop()||'';
    if(itemId && /^[0-9]+$/.test(itemId)){const fallback=safeUrl(new URL('/i3f/v20/'+itemId+'/manifest',start.origin).toString());fetched=await fetchPublicWithRetries(fallback,requestHeaders);response=fetched.response;final=fetched.url;}
  }
  if(response.status===403&&start.hostname==='portacultura.gr.ch'&&start.pathname.startsWith('/api/records/')){
    const recordId=start.pathname.split('/').filter(Boolean)[2]||'';
    if(/^[a-f0-9]{32}$/i.test(recordId)){const publicPage=safeUrl('https://portacultura.gr.ch/records/'+recordId);fetched=await fetchPublicWithRetries(publicPage,requestHeaders);response=fetched.response;final=fetched.url;}
  }
  if(!response.ok)throw new Error('SOURCE_HTTP_'+response.status);
  const type=(response.headers.get('content-type')||'').toLowerCase();
  const length=Number(response.headers.get('content-length')||0);
  if(length>MAX_RESPONSE_BYTES)throw new Error('SOURCE_TOO_LARGE');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength>MAX_RESPONSE_BYTES)throw new Error('SOURCE_TOO_LARGE');
  if(type.includes('json')){
    try{
      const json=JSON.parse(new TextDecoder().decode(bytes));
      if(Array.isArray(json?.sequences)){
        const extracted=extractIIIFManifest(json);
        return {status:'captured_text',title:extracted.title,text:extracted.text.slice(0,MAX_TEXT_CHARS),contentType:type,pageCount:extracted.pageCount,finalUrl:final.toString(),discoveredLinks:extracted.links};
      }
      const links:Array<{url:string;label:string;rightsReview?:string}>=[];const lines=[lead.title];
      const continuation=json?.continue;
      if(continuation&&typeof continuation==='object'){const next=new URL(final.toString());for(const [k,v] of Object.entries(continuation))next.searchParams.set(k,String(v));links.push({url:next.toString(),label:'Search pagination continuation'});}
      // OpenDataSoft Explore API: datasets catalogue and dataset record pages.
      if(Array.isArray(json?.datasets)){for(const entry of json.datasets){const dataset=entry.dataset||entry;const id=String(dataset.dataset_id||dataset.id||'');const meta=dataset.metas?.default||dataset.metas||{};const title=String(meta.title||dataset.dataset_id||id);const description=String(meta.description||'').replace(/\s+/g,' ').trim().slice(0,600);if(id){const apiBase=final.origin+'/api/explore/v2.1';const base=apiBase+'/catalog/datasets/'+encodeURIComponent(id);links.push({url:new URL(base,final.origin).toString(),label:'Graubünden open-data dataset: '+title});links.push({url:new URL(base+'/records?limit=20&offset=0',final.origin).toString(),label:'Dataset records: '+title});lines.push(title+' | '+id+(description?' | '+description:''));}}const total=Number(json.total_count||0),limit=Number(json.limit||20),offset=Number(json.offset||0);if(total>offset+(json.datasets?.length||0)&&offset<80){const next=new URL(final.toString());next.searchParams.set('offset',String(offset+limit));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      else if(Array.isArray(json?.records)){for(const entry of json.records){const record=entry.record||entry;const fields=record.fields||record;const id=String(record.id||record.recordid||'');const title=String(fields.title||fields.name||fields.label||id||'Data record');const summary=JSON.stringify(fields).slice(0,1000);lines.push(title+' | '+id+' | '+summary);}const total=Number(json.total_count||0),limit=Number(json.limit||20),offset=Number(json.offset||0);if(total>offset+(json.records?.length||0)&&offset<80){const next=new URL(final.toString());next.searchParams.set('offset',String(offset+limit));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      // Memobase Linked Open Data API (CC0 metadata) search results.
      if(Array.isArray(json?.['hydra:member'])){for(const item of json['hydra:member']){const id=String(item['@id']||item.id||item.identifier||'');const title=String(item.title||item.label||item.name||id).replace(/\s+/g,' ').trim();const summary=String(item.abstract||item.description||item.summary||'').replace(/\s+/g,' ').trim().slice(0,700);if(id){const url=/^https?:\/\//i.test(id)?id:new URL('/record/'+encodeURIComponent(id),final.origin).toString();links.push({url,label:'Memobase record: '+title});lines.push(title+' | '+id+(summary?' | '+summary:''));}}const next=json['hydra:view']?.['hydra:next']||json['hydra:next'];if(next){const nextUrl=typeof next==='string'?next:String(next['@id']||next.id||'');if(nextUrl)links.push({url:new URL(nextUrl,final.toString()).toString(),label:'Search pagination continuation'});}}
      // Wikimedia Commons API: retain source page, direct original only when its record declares an open reuse licence.
      if(json?.query?.pages){for(const page of Object.values(json.query.pages) as any[]){const info=page?.imageinfo?.[0]||{};const meta=info.extmetadata||{};const lic=String(meta.LicenseShortName?.value||meta.UsageTerms?.value||meta.License?.value||'').replace(/<[^>]+>/g,' ').trim();const title=String(page.title||lead.title);const description=String(meta.ImageDescription?.value||meta.ObjectName?.value||'').replace(/<[^>]+>/g,' ').trim().slice(0,1200);lines.push(title+(lic?' | licence: '+lic:'')+(description?' | '+description:''));if(info.descriptionurl)links.push({url:info.descriptionurl,label:title+(lic?' | '+lic:'')+(description?' | '+description:''),...(lic?{rightsReview:lic}:{})});if(info.url&&mayStoreArchiveOriginal(lic))links.push({url:info.url,label:'Original image: '+title,rightsReview:lic});}}
      // Wikipedia API search results.
      else if(Array.isArray(json?.query?.search)){for(const item of json.query.search){const title=String(item.title||'');const snippet=String(item.snippet||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();if(title){links.push({url:new URL('/wiki/'+encodeURIComponent(title.replace(/ /g,'_')),final.origin).toString(),label:'Wikipedia: '+title});lines.push(title+(snippet?' | '+snippet:''));}}}
      // Wikidata entity search.
      else if(Array.isArray(json?.search)){for(const item of json.search){const id=String(item.id||'');const label=String(item.label||item.description||id);if(/^Q\d+$/.test(id)){links.push({url:'https://www.wikidata.org/wiki/'+id,label:'Wikidata: '+label});lines.push(id+' | '+label+' | '+String(item.description||''));}}if(json['search-continue']){const next=new URL(final.toString());next.searchParams.set('search-continue',String(json['search-continue']));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      // Internet Archive advanced-search results.
      else if(Array.isArray(json?.response?.docs)){for(const item of json.response.docs){const id=String(item.identifier||'');const title=String(item.title||id);if(id){links.push({url:'https://archive.org/details/'+encodeURIComponent(id),label:'Internet Archive: '+title});lines.push(title+' | '+id+' | '+String(item.date||'')+' | '+String(item.mediatype||''));}}const total=Number(json.response.numFound||0),rows=Number(final.searchParams.get('rows')||25),page=Number(final.searchParams.get('page')||1);if(total>page*rows&&page<8){const next=new URL(final.toString());next.searchParams.set('page',String(page+1));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      // Google Books search.
      else if(Array.isArray(json?.items)){for(const item of json.items){const id=String(item.id||'');const info=item.volumeInfo||{};const title=String(info.title||id);if(id){links.push({url:'https://books.google.com/books?id='+encodeURIComponent(id),label:'Book catalogue: '+title});lines.push(title+' | '+String(info.authors||'')+' | '+String(info.publishedDate||'')+' | '+String(info.description||'').slice(0,500));}}const total=Number(json.totalItems||0),start=Number(final.searchParams.get('startIndex')||0),step=Number(final.searchParams.get('maxResults')||20);if(total>start+json.items.length&&start<80){const next=new URL(final.toString());next.searchParams.set('startIndex',String(start+step));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      // OpenAlex works search results.
      else if(Array.isArray(json?.results)){for(const item of json.results){const id=String(item.id||'');const title=String(item.title||id);const doi=String(item.doi||'');if(id){links.push({url:id,label:'Research catalogue: '+title});lines.push(title+' | '+String(item.publication_year||'')+' | '+String(item.type||'')+' | '+doi);}}if(json.meta?.next_cursor){const next=new URL(final.toString());next.searchParams.set('cursor',String(json.meta.next_cursor));links.push({url:next.toString(),label:'Search pagination continuation'});}}
      // Wayback CDX rows (header row followed by snapshot records).
      else if(Array.isArray(json)&&json.length>1&&Array.isArray(json[0])){for(const row of json.slice(1)){if(row.length>=3&&/^\d{14}$/.test(String(row[1]))&&/^https?:\/\//.test(String(row[2]))){links.push({url:'https://web.archive.org/web/'+row[1]+'/'+row[2],label:'Wayback snapshot '+row[1]+' '+row[2]});}}}
      const normalized=normalizeArchiveDiscoveredLinks(links,final.toString()).slice(0,100);
      const extractLimit=mayStoreArchiveOriginal(lead.rightsReview)?MAX_TEXT_CHARS:MAX_UNLICENSED_EXTRACT_CHARS;
      return {status:lines.length>1?'captured_text':'metadata_only',title:lead.title,text:lines.join('\n').slice(0,extractLimit),contentType:type,finalUrl:final.toString(),reason:lines.length>1?undefined:'JSON_SEARCH_NO_RESULTS',discoveredLinks:normalized};
    }catch(error){throw new Error('JSON_METADATA_PARSE_FAILED:'+String((error as Error)?.message||error).slice(0,100));}
  }
  if(type.includes('pdf') || final.pathname.toLowerCase().endsWith('.pdf') || (bytes[0]===0x25&&bytes[1]===0x50&&bytes[2]===0x44&&bytes[3]===0x46)){
     const pdf=await getDocumentProxy(bytes,{maxImageSize:16000000});
     const printed=await extractPrintedDocument(bytes,{mimeType:'application/pdf',language:'deu+fra+ita+eng',maxPages:MAX_PDF_PAGES});
     if(pdf.numPages>MAX_PDF_PAGES)throw new Error('PDF_PAGE_LIMIT');
     const text=String(printed.text||'').replace(/\u0000/g,'').trim();
     if(text.length<80)return {status:'manual_review',title:lead.title,text:'',contentType:'application/pdf',pageCount:pdf.numPages,finalUrl:final.toString(),reason:'PDF_TEXT_AND_OCR_INSUFFICIENT',textExtractionMethod:printed.method,ocrLanguage:printed.language,ocrPages:printed.ocrPages||0,ocrLayoutFallbackPages:printed.ocrLayoutFallbackPages||[],ocrLayout:printed.ocrLayout||[],ocrNeedsReview:true,ocrError:printed.ocrError,...(mayStoreArchiveOriginal(lead.rightsReview)?{originalBase64:Buffer.from(bytes).toString('base64'),originalSha256:createHash('sha256').update(bytes).digest('hex'),originalSizeBytes:bytes.byteLength,originalExtension:'pdf'}:{})};
      const linkResult=await extractLinks(pdf).catch(()=>({links:[]} as any));
      return {status:'captured_text',title:lead.title,text:text.slice(0,mayStoreArchiveOriginal(lead.rightsReview)?MAX_TEXT_CHARS:MAX_UNLICENSED_EXTRACT_CHARS),contentType:'application/pdf',pageCount:pdf.numPages,finalUrl:final.toString(),textExtractionMethod:printed.method,ocrLanguage:printed.language,ocrPages:printed.ocrPages||0,ocrLayoutFallbackPages:printed.ocrLayoutFallbackPages||[],ocrLayout:printed.ocrLayout||[],ocrNeedsReview:printed.needsReview,discoveredLinks:(linkResult.links||[]).flat().filter((u:string)=>/^https:\/\//i.test(u)).map((url:string)=>({url,label:'PDF embedded link'})).slice(0,20),...(mayStoreArchiveOriginal(lead.rightsReview)?{originalBase64:Buffer.from(bytes).toString('base64'),originalSha256:createHash('sha256').update(bytes).digest('hex'),originalSizeBytes:bytes.byteLength,originalExtension:'pdf'}:{})};
  }
  const imageMediaType=type.split(';')[0].trim().toLowerCase();const imagePng=bytes.length>8&&Buffer.from(bytes).subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const imageJpeg=bytes[0]===255&&bytes[1]===216;const imageBmp=bytes[0]===66&&bytes[1]===77;const imageTiff=(bytes[0]===73&&bytes[1]===73)||(bytes[0]===77&&bytes[1]===77);const imageMime=imageMediaType.startsWith('image/')?imageMediaType:imagePng?'image/png':imageJpeg?'image/jpeg':imageBmp?'image/bmp':imageTiff?'image/tiff':'';
  if(/^image\/(?:png|jpeg|tiff|bmp)$/i.test(imageMime)){
    const printed=await extractPrintedDocument(bytes,{mimeType:imageMime,language:'deu+fra+ita+eng'});
    const text=String(printed.text||'').replace(/\u0000/g,'').trim();
    const originalExtension=imageMime.includes('png')?'png':imageMime.includes('tiff')?'tiff':imageMime.includes('bmp')?'bmp':'jpg';
    if(text.length<80)return {status:'manual_review',title:lead.title,text:'',contentType:imageMime,finalUrl:final.toString(),reason:'IMAGE_OCR_INSUFFICIENT',textExtractionMethod:printed.method,ocrLanguage:printed.language,ocrPages:printed.ocrPages||0,ocrLayoutFallbackPages:printed.ocrLayoutFallbackPages||[],ocrNeedsReview:true,ocrError:printed.ocrError,...(mayStoreArchiveOriginal(lead.rightsReview)?{originalBase64:Buffer.from(bytes).toString('base64'),originalSha256:createHash('sha256').update(bytes).digest('hex'),originalSizeBytes:bytes.byteLength,originalExtension}:{})};
    return {status:'captured_text',title:lead.title,text:text.slice(0,MAX_TEXT_CHARS),contentType:imageMime,finalUrl:final.toString(),textExtractionMethod:printed.method,ocrLanguage:printed.language,ocrPages:printed.ocrPages||0,ocrLayoutFallbackPages:printed.ocrLayoutFallbackPages||[],ocrNeedsReview:printed.needsReview,...(mayStoreArchiveOriginal(lead.rightsReview)?{originalBase64:Buffer.from(bytes).toString('base64'),originalSha256:createHash('sha256').update(bytes).digest('hex'),originalSizeBytes:bytes.byteLength,originalExtension}:{})};
  }
  if(!type.includes('html') && !type.startsWith('text/'))return {status:'metadata_only',title:lead.title,text:'',contentType:type||'unknown',finalUrl:final.toString(),reason:'NON_TEXT_SOURCE',...(mayStoreArchiveOriginal(lead.rightsReview)?{originalBase64:Buffer.from(bytes).toString('base64'),originalSha256:createHash('sha256').update(bytes).digest('hex'),originalSizeBytes:bytes.byteLength,originalExtension:type.includes('jpeg')||type.includes('jpg')?'jpg':type.includes('png')?'png':type.includes('tiff')?'tif':type.includes('webp')?'webp':type.includes('gif')?'gif':'bin'}:{})};
  const html=new TextDecoder().decode(bytes);
  if(/captcha|access denied|robot check|verify you are human/i.test(html.slice(0,50000)))throw new Error('ACCESS_CHALLENGE');
  const parsed=extractArchiveHtml(html);
  const localityProfile=ARCHIVE_LOCALITIES.find(item=>item.id===lead.locality);
  const graphLinks=localityProfile?discoverLocalWebGraph(html,final.toString(),{id:localityProfile.id,name:localityProfile.canonicalName,aliases:localityProfile.aliases}).map(item=>({url:item.url,label:item.text})):[];
  const discoveredLinks=normalizeArchiveDiscoveredLinks([...parsed.links,...graphLinks],final.toString()).slice(0,100);
  if(lead.family==='e_periodica_discovery'&&isEPeriodicaBoilerplateText(parsed.text))return {status:'manual_review',title:parsed.title||lead.title,text:'',contentType:type||'text/html',finalUrl:final.toString(),reason:'EPERIODICA_FULLTEXT_OR_OCR_REQUIRED',discoveredLinks};
  return {status:parsed.text.length>60?'captured_text':'metadata_only',title:parsed.title||lead.title,text:parsed.text.slice(0,mayStoreArchiveOriginal(lead.rightsReview)?MAX_TEXT_CHARS:MAX_UNLICENSED_EXTRACT_CHARS),contentType:type||'text/html',finalUrl:final.toString(),reason:parsed.text.length>60?undefined:'NO_SUBSTANTIVE_TEXT',discoveredLinks};
}
function jsonl(rows:any[]):string{return rows.length?rows.map(x=>JSON.stringify(x)).join('\n')+'\n':'';}
function parseJsonl(value:string):any[]{return value.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));}
function archivePeriodIncludesYear(value:string,year:number):boolean{const found=String(value||'').match(/[0-9]{4}/g)||[];const years=found.map(Number).filter(y=>y>=2006&&y<=2026);if(years.length>=2)return year>=Math.min(...years)&&year<=Math.max(...years);return years.includes(year);}
function buildArchiveYearCoverage(docs:any[],properties:any[]):Record<string,any>{const result:Record<string,any>={};for(let year=2006;year<=2026;year++){const sourcePeriodClaims=docs.filter((doc:any)=>archivePeriodIncludesYear(String(doc.sourcePeriod||doc.period||''),year)).length;const publishedDocuments=docs.filter((doc:any)=>{const explicit=String(doc.publishedAt||'').slice(0,4)||String(doc.title||'').match(/[0-9]{4}/)?.[0]||'';return explicit===String(year);}).length;const propertyCandidates=properties.filter((item:any)=>(item.rentalEpisodes||[]).some((episode:any)=>String(episode.from||'').slice(0,4)===String(year))).length;result[year]={sourcePeriodClaims,publishedDocuments,propertyCandidates};}return result;}
async function buildArchiveQueueSummary(inventory:any,entries:any[],now:string,updates:Record<string,any>={}):Promise<string>{
 const records=Array.isArray(inventory.records)?inventory.records:[];const years=Array.from({length:21},(_,i)=>2006+i);
 const summary:any={schemaVersion:1,generatedAt:now,period:{from:2006,to:2026},coverageBasis:{publishedDocuments:'explicit publishedAt metadata only',sourcePeriodClaims:'inventory period labels, not proof of a document for every year'},localities:{}};
 for(const locality of LOCALITIES){
  const rows=records.filter((r:any)=>r.locality===locality);const counts:any={pending:0,captured:0,metadata_only:0,manual_review:0,error:0,other:0};const byFamily:any={};
  const bucket=(r:any)=>{const s=String(r.fullCaptureStatus||r.discoveryStatus||'pending');if(s==='pending'||!r.fullCaptureStatus)return 'pending';if(s==='metadata_only')return 'metadata_only';if(s==='manual_review')return 'manual_review';if(s.startsWith('captured'))return 'captured';if(s==='error'||s==='source_error')return 'error';return 'other';};
  for(const r of rows){const s=bucket(r);counts[s]++;const family=String(r.family||'unknown');byFamily[family]??={pending:0,captured:0,metadata_only:0,manual_review:0,error:0,other:0,total:0};byFamily[family][s]++;byFamily[family].total++;}
  const base='data/immogr/archive/'+locality;const manifestText=updates[base+'/manifest.json']??await readExistingBlobFromTree(entries,base+'/manifest.json');const manifest=JSON.parse(String(manifestText||'{}'));const yearCoverage:any={};
  for(const year of years){const periodClaims=rows.filter((r:any)=>archivePeriodIncludesYear(String(r.period||''),year)).length;const stored=manifest.yearCoverage?.[year]||{};yearCoverage[year]={sourcePeriodClaims:periodClaims,publishedDocuments:Number(stored.publishedDocuments||0),propertyCandidates:Number(stored.propertyCandidates||0)};}
  summary.localities[locality]={queue:{total:rows.length,...counts},byFamily,documents:Number(manifest.totals?.documents||0),manualDocuments:Number(manifest.processing?.manualDocuments||0),propertyCandidates:Number(manifest.totals?.propertyRecords||0),yearCoverage};
 }
 return JSON.stringify(summary,null,2)+'\n';
}

function emptyManifest(id:string,name:string,now:string):any{const period=archivePeriodForLocality(id);return {schemaVersion:1,archiveType:'immogr-locality-historical-archive',localityId:id,localityName:name,canton:'GR',researchPeriod:period,createdAt:now,updatedAt:now,status:'collecting',sourceFamilies:ARCHIVE_SOURCE_FAMILIES.map(([family,label,priority])=>({id:family,label,priority,status:'not_started',sourceCount:0,documentCount:0})),totals:{sources:0,documents:0,pages:0,entries:0,propertyRecords:0},completeness:{assessedAt:null,complete:false,unresolvedFamilies:ARCHIVE_SOURCE_FAMILIES.map(([family])=>family),notes:['Locality workspace initialized. Source coverage and rental-property completeness are not asserted until evidence is independently discovered and captured.']}};}
async function runArchiveCollectionSingleCycle(skipUrls:string[]=[],runId='untracked',requestedLocalityId?:string):Promise<Record<string,unknown>>{
   let activeLead:Lead|undefined;
  try{
    if(!TOKEN)return {status:'blocked',reason:'IMMOGR_GITHUB_TOKEN_NOT_CONFIGURED'};
    const ref=await apiRequest('/git/ref/heads/main');
    const parentSha=String(ref?.object?.sha||'');
    if(!/^[a-f0-9]{40}$/i.test(parentSha))throw new Error('INVALID_MAIN_REF');
    const commit=await apiRequest('/git/commits/'+parentSha);
    const tree=await apiRequest('/git/trees/'+commit.tree.sha+'?recursive=1');
    if(tree.truncated)throw new Error('GITHUB_TREE_TRUNCATED');
    const entries=tree.tree||[];(entries as any).__refSha=parentSha;
    const readText=async(path:string,fallback:string)=>{const item=entries.find((x:any)=>x.path===path);if(!item)return fallback;return readExistingBlobFromTree(entries,path);};
    const inventory=JSON.parse(await readText(INVENTORY_PATH,'{}'));
    const rawRecords:Lead[]=Array.isArray(inventory.records)?inventory.records:[];
    const ocrBackfillQueued=queueScannedPdfOcrBackfill(rawRecords,new Date().toISOString());
    const preparedQueue=prepareArchiveQueue(rawRecords);
    const records=preparedQueue.records;
    const rejectedRecords=preparedQueue.rejectedJunk;
    const rejectedIrrelevant=preparedQueue.rejectedIrrelevant;
    const manualReviewCount=preparedQueue.manualReviewCount;
    inventory.records=records;
    const lead=selectNextArchiveLead(records,String(inventory.collectionCursorLocality||''),skipUrls,requestedLocalityId);
    activeLead=lead||undefined;
    if(lead&&!skipUrls.includes(lead.url))skipUrls.push(lead.url);
    if(!lead){if(rejectedRecords||rejectedIrrelevant){const cleaned=await persistArchiveChanges({parentSha,entries,inventory,updates:{},now:new Date().toISOString(),leadUrl:'immogr-relevance-cleanup'});return {status:'queue_cleaned',rejectedRecords,rejectedIrrelevant,manualReviewCount,commitSha:cleaned.commitSha};}return {status:'idle',reason:'all_seed_leads_processed',localities:LOCALITIES,manualReviewCount,ocrBackfillQueued};}
    const locality=String(lead.locality);
    const now=new Date().toISOString();
    const sourceId=stableArchiveId(lead.url);
    let capture:{status:string;title:string;text:string;contentType:string;pageCount?:number;finalUrl:string;reason?:string;textExtractionMethod?:string;ocrLanguage?:string;ocrPages?:number;ocrLayoutFallbackPages?:number[];ocrLayout?:Array<{page:number;x:number;y:number;width:number;height:number;confidence:number;text:string}>;ocrNeedsReview?:boolean;ocrError?:string;discoveredLinks?:Array<{url:string;label:string;rightsReview?:string}>;originalBase64?:string;originalSha256?:string;originalSizeBytes?:number;originalExtension?:string};
    try{capture=await fetchPublicLead(lead);}
    catch(error){
      const attempts=Number(lead.attempts||0)+1;
      lead.attempts=attempts;lead.lastAttemptAt=now;const lastError=String((error as Error)?.message||error).slice(0,220);lead.lastError=lastError;
      const failure=classifyArchiveCaptureFailure(lastError);
      // A URL that cannot be opened or downloaded is sent to manual review
      // after the first failure; automated cycles move on to the next source.
      lead.fullCaptureStatus='manual_review';
      lead.manualReviewReason='AUTO_FETCH_FAILED_MANUAL_ACTION_REQUIRED: '+lastError;
      delete lead.nextAttemptAt;
      lead.failureClass=failure.failureClass;
      lead.discoveryStatus='capture_attempted';
      inventory.collectionCursorLocality=locality;inventory.lastCollectionAt=now;
      const changed=await persistArchiveChanges({parentSha,entries,inventory,updates:{},now,leadUrl:lead.url});
      return {status:'source_error',locality,sourceId,attempts,reason:lead.lastError,commitSha:changed.commitSha};
    }
    const capturedEvidence=[archiveUrlEvidence(capture.finalUrl),capture.title,capture.text].filter(Boolean).join(' ');
    if(isArchiveJunkTitle(capture.title)||isArchiveSearchListingUrl(capture.finalUrl)){
      lead.fullCaptureStatus='manual_review';lead.manualReviewReason='Capture returned an error/interstitial/search index; the page itself is not archived';
      inventory.collectionCursorLocality=locality;inventory.lastCollectionAt=now;
      const changed=await persistArchiveChanges({parentSha,entries,inventory,updates:{},now,leadUrl:lead.url});
      return {status:'manual_review',locality,reason:lead.manualReviewReason,commitSha:changed.commitSha};
    }
    if(!hasLocalitySignal(locality,capturedEvidence)){
      inventory.records=records.filter((row:any)=>String(row.url||'')!==String(lead.url||''));
      inventory.collectionCursorLocality=locality;inventory.lastCollectionAt=now;
      const changed=await persistArchiveChanges({parentSha,entries,inventory,updates:{},now,leadUrl:lead.url});
      return {status:'filtered',locality,reason:'Captured title/text has no whole-phrase locality signal',commitSha:changed.commitSha};
    }
    const base='data/immogr/archive/'+locality;
    const docPath=base+'/documents.jsonl',registryPath=base+'/source-registry.json',manifestPath=base+'/manifest.json';
    const docs=parseJsonl(await readText(docPath,''));
    const existing=docs.find((d:any)=>d.url===lead.url||d.sourceId===sourceId);
    const textPath=capture.text?base+'/extracted/text/'+sourceId+'.txt':'';
    const originalPath=capture.originalBase64?base+'/originals/'+sourceId+'.'+String(capture.originalExtension||'bin'):'';
    const document={
      documentId:'doc-'+sourceId.slice(4),localityId:locality,sourceId,title:capture.title||lead.title,url:capture.finalUrl,
      publisher:new URL(lead.url).hostname,publisherTitle:lead.title,sourceFamily:lead.family,publishedAt:null,retrievedAt:now,
      contentType:capture.contentType,pageCount:capture.pageCount||undefined,textExtractionMethod:capture.textExtractionMethod||undefined,ocrLanguage:capture.ocrLanguage||undefined,ocrPages:capture.ocrPages||undefined,ocrLayoutFallbackPages:capture.ocrLayoutFallbackPages?.length?capture.ocrLayoutFallbackPages:undefined,ocrLayout:mayStoreArchiveOriginal(lead.rightsReview)&&capture.ocrLayout?.length?capture.ocrLayout.slice(0,500):undefined,ocrNeedsReview:capture.ocrNeedsReview||undefined,ocrError:capture.ocrError||undefined,extractedText:capture.text||undefined,textPath:textPath||undefined,
      accessStatus:capture.status,rightsStatus:lead.rightsReview||'pending',textSha256:capture.text?createHash('sha256').update(capture.text).digest('hex'):undefined,originalPath:originalPath||undefined,originalBytes:capture.originalSizeBytes,originalSha256:capture.originalSha256,
      captureReason:capture.reason||undefined,sourcePeriod:lead.period||undefined
    };
    if(existing)Object.assign(existing,document);else docs.push(document);
    const reg=JSON.parse(await readText(registryPath,'{"sources":[]}'));
    const sourceRows=Array.isArray(reg)?reg:(Array.isArray(reg.sources)?reg.sources:[]);
    const sourceRecord={sourceId,localityId:locality,name:lead.title,canonicalUrl:lead.url,canonicalDomain:new URL(lead.url).hostname,sourceFamily:lead.family,firstSeenAt:existing?.retrievedAt||now,lastCheckedAt:now,rightsStatus:lead.rightsReview||'pending',status:capture.status};
    const sourceIndex=sourceRows.findIndex((s:any)=>s.sourceId===sourceId);
    if(sourceIndex>=0)sourceRows[sourceIndex]=sourceRecord;else sourceRows.push(sourceRecord);
    const name=ARCHIVE_LOCALITIES.find(item=>item.id===locality)?.canonicalName||locality;
    const manifest=JSON.parse(await readText(manifestPath,JSON.stringify(emptyManifest(locality,name,now))));
    const manualDocs=await readManualUploadDocuments(locality);
    manifest.updatedAt=now;manifest.status='collecting';manifest.totals={...manifest.totals,sources:sourceRows.length+manualDocs.length,documents:docs.length,pages:docs.reduce((n:number,d:any)=>n+Number(d.pageCount||0),0),propertyRecords:Number(manifest.totals?.propertyRecords||0)};
    const fam=Array.isArray(manifest.sourceFamilies)?manifest.sourceFamilies:[];
     for(const [family,label,priority] of ARCHIVE_SOURCE_FAMILIES){if(!fam.some((item:any)=>item.id===family))fam.push({id:family,label,priority,status:'not_started',sourceCount:0,documentCount:0});}
    for(const family of fam){const manualFamily=manualDocs.filter((doc:any)=>doc.sourceFamily===family.id).length;family.sourceCount=sourceRows.filter((row:any)=>row.sourceFamily===family.id).length+manualFamily;family.documentCount=docs.filter((doc:any)=>doc.sourceFamily===family.id).length+manualFamily;if(family.id==='owner_supplied_public_exports')family.status=manualFamily?'partially_collected':'not_started';}
    const family=fam.find((f:any)=>f.id===lead.family);
    if(!family)fam.push({id:lead.family,label:lead.family,priority:1,status:'partially_collected',sourceCount:sourceRows.filter((row:any)=>row.sourceFamily===lead.family).length,documentCount:docs.filter((doc:any)=>doc.sourceFamily===lead.family).length});
    if(!fam.some((f:any)=>f.id==='owner_supplied_public_exports')&&manualDocs.length)fam.push({id:'owner_supplied_public_exports',label:'Owner-supplied permitted public-source exports',priority:5,status:'partially_collected',sourceCount:manualDocs.length,documentCount:manualDocs.length});
    manifest.sourceFamilies=fam;
    manifest.processing={...(manifest.processing||{}),manualDocuments:manualDocs.length};
    lead.sourceId=sourceId;lead.attempts=0;delete lead.nextAttemptAt;delete lead.lastError;delete lead.failureClass;lead.lastAttemptAt=now;lead.finalUrl=capture.finalUrl;lead.originalPath=originalPath||undefined;lead.fullCaptureStatus=capture.status;lead.captureReason=capture.reason||null;lead.capturedAt=now;lead.discoveryStatus='captured';inventory.collectionCursorLocality=locality;inventory.lastCollectionAt=now;
    const stripSlash=(value:string)=>value.endsWith('/')?value.slice(0,-1):value;
    const canonicalLink=(value:string)=>{try{const u=new URL(decodeArchiveHtmlAttribute(value));u.hash='';return stripSlash(u.toString());}catch{return value;}};
    const knownUrls=new Set(records.map(r=>canonicalLink(r.url)));
    const normalizedLinks=normalizeArchiveDiscoveredLinks(capture.discoveredLinks||[],capture.finalUrl);
    const childLinks=shouldExpandArchiveChildren(records,lead)?normalizedLinks.filter(link=>{try{
      const u=safeUrl(link.url);
      const sameSite=isSameSiteUrl(capture.finalUrl,u.toString());
      const hint=(link.label+' '+u.pathname+' '+u.search).toLowerCase();
      const archiveHint=/(archiv|geschichte|chronik|brosch|katalog|catalogue|catalog|karte|map|foto|bild|image|iiif|canvas|scan|museum|dokument|document|prospekt|tourismus|ortsnamen|publikation|newspaper|periodical|collection|snapshot|book|file|research|heritage|cultura|record|object|article|digital|manuscript|handschrift|letter|brief|journal|issue|volume|postcard|plan|report|index|item|unterkunft|ferienwohnung|ferienhaus|gastgeber)/i.test(hint)||hint.includes('.pdf');
      const localHint=hasLocalitySignal(locality,link.label+' '+u.toString()+' '+capture.title+' '+capture.text);
      const blockedHosts=['booking.com','airbnb.com','vrbo.com','homegate.ch','immoscout24.ch','comparis.ch','flatfox.ch','realadvisor.ch','tripadvisor.com','expedia.com','agoda.com','facebook.com','instagram.com','google.com','bing.com','yahoo.com'];
      const blockedHost=blockedHosts.some(host=>u.hostname===host||u.hostname.endsWith('.'+host));
      const excluded=blockedHost||isArchiveSearchListingUrl(u.toString())||/[?&](utm_[^=]*|gclid|fbclid)=/i.test(u.search);
      const key=stripSlash(u.toString());
      return sameSite&&!excluded&&!isArchiveJunkTitle(link.label)&&archiveHint&&localHint&&!knownUrls.has(key)&&!isIrrelevantCurrentTourismSource(lead.family,link.label,u.toString());
    }catch{return false;}}).slice(0,12):[];
    for(const link of childLinks){
      const url=canonicalLink(link.url);
      knownUrls.add(stripSlash(url));
      const childLocality=inferArchiveLinkLocality(link.label,url,locality);
      const childFamily=lead.family;
      records.push({recordId:stableArchiveId(url),sourceId:stableArchiveId(url),locality:childLocality,family:childFamily,title:link.label||url,url,period:'Discovered as a linked public archive/document from '+lead.title,discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:link.rightsReview||lead.rightsReview||'pending',discoveredFrom:lead.url});
    }
    const updates:Record<string,any>={[docPath]:jsonl(docs),[registryPath]:JSON.stringify({sources:sourceRows},null,2)+'\n',[manifestPath]:JSON.stringify(manifest,null,2)+'\n'};
    if(textPath)updates[textPath]=capture.text;
    if(originalPath&&capture.originalBase64)updates[originalPath]={base64:capture.originalBase64};
    const result=await persistArchiveChanges({parentSha,entries,inventory,updates,now,leadUrl:lead.url});
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'archive-collector',event:'source_archived',runId,localityId:locality,sourceId,title:String(lead.title||'').slice(0,180),sourceFamily:lead.family,captureStatus:capture.status,contentType:capture.contentType,textChars:capture.text.length,textBytes:Buffer.byteLength(capture.text,'utf8'),pageCount:capture.pageCount||0,discoveredLinks:(capture.discoveredLinks||[]).length,storedText:Boolean(textPath),storedOriginal:Boolean(originalPath),documentPath:docPath,registryPath,manifestPath,textPath:textPath||null,originalPath:originalPath||null,archiveBytes:result.archiveBytes,commitSha:result.commitSha}));
    return {status:'captured',locality,sourceId,title:lead.title,captureStatus:capture.status,contentType:capture.contentType,textChars:capture.text.length,pageCount:capture.pageCount||0,commitSha:result.commitSha,archiveBytes:result.archiveBytes};
  }catch(error){const reason=String((error as Error)?.message||error).slice(0,220);console.error('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'archive-collector',event:'source_capture_failed',runId,localityId:activeLead?.locality||null,sourceId:activeLead?stableArchiveId(activeLead.url):null,sourceFamily:activeLead?.family||null,errorCode:reason}));return {status:'error',url:activeLead?.url,locality:activeLead?.locality,reason};}
}
export function selectNextDiscoveryLocality<T extends {id:string}>(targets:T[],cursor:string):T|null {
  if(!targets.length)return null;
  const start=targets.findIndex(item=>item.id===cursor);
  return targets[(Math.max(-1,start)+1)%targets.length]||null;
}
export function selectDiscoveryLocalityBatch<T extends {id:string}>(targets:T[],cursor:string,limit=5):T[] {
  if(!targets.length)return [];
  const start=targets.findIndex(item=>item.id===cursor);
  const count=Math.max(1,Math.min(targets.length,Math.floor(Number(limit)||1)));
  return Array.from({length:count},(_,offset)=>targets[(Math.max(-1,start)+1+offset)%targets.length]);
}
export function selectPriorityArchiveLocalities<T extends {id:string}>(targets:T[],cursor:string,cardCounts:Record<string,number>,limit=5):T[] {
  if(!targets.length)return [];
  const start=targets.findIndex(item=>item.id===cursor);
  const distance=(index:number)=>(index-start-1+targets.length)%targets.length;
  const ordered=[...targets].sort((a,b)=>{
    const countA=Math.max(0,Number(cardCounts[a.id]||0));
    const countB=Math.max(0,Number(cardCounts[b.id]||0));
    if(countA!==countB)return countA-countB;
    return distance(targets.indexOf(a))-distance(targets.indexOf(b));
  });
  const count=Math.max(1,Math.min(targets.length,Math.floor(Number(limit)||1)));
  return ordered.slice(0,count);
}
export function parseWaybackCdxResponse(payload:string):Array<{original:string;timestamp:string;statuscode:string;mimetype:string;digest:string}>{
  let rows:any;try{rows=JSON.parse(payload);}catch{return [];}
  if(!Array.isArray(rows)||rows.length<2||!Array.isArray(rows[0]))return [];
  const headers=rows[0].map(String);
  return rows.slice(1).filter(Array.isArray).map((row:any[])=>Object.fromEntries(headers.map((key,index)=>[key,String(row[index]??'')])) as any)
    .filter((row:any)=>row.original&&/^https?:\/\//i.test(row.original)&&row.statuscode==='200');
}
function decodeArchiveHtml(value:string):string{return String(value||'').replace(/&amp;/gi,'&').replace(/&quot;/gi,String.fromCharCode(34)).replace(/&#39;|&apos;/gi,String.fromCharCode(39)).replace(/&nbsp;/gi,' ').replace(/&#(\d+);/g,(_m,n)=>String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi,(_m,n)=>String.fromCodePoint(parseInt(n,16)));}
export function extractArchiveCatalogueLinks(html:string,baseUrl:string,pathMarker:string):Array<{url:string;title:string}>{
  const output:Array<{url:string;title:string}>=[];const seen=new Set<string>();
  const anchor=/<a\b[^>]*href\s*=\s*(['\"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;let match:RegExpExecArray|null;
  while((match=anchor.exec(String(html||'')))!==null){
    const href=decodeArchiveHtml(match[2]);if(!href.toLowerCase().includes(pathMarker.toLowerCase()))continue;
    let url:URL;try{url=new URL(href,baseUrl);}catch{continue;}
    if(url.protocol!=='https:'||seen.has(url.toString())||isArchiveSearchListingUrl(url.toString()))continue;
    if(pathMarker==='/view/'&&url.hostname!=='www.e-periodica.ch')continue;
    if(pathMarker==='/Record/'&&url.hostname!=='swisscollections.ch'&&!url.hostname.endsWith('.swisscollections.ch'))continue;
    const title=decodeArchiveHtml(match[3].replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
    seen.add(url.toString());output.push({url:url.toString(),title:title.slice(0,400)||url.pathname});
  }
  return output;
}
export function isAccommodationCatalogueRecordTitle(title:string):boolean {
  return /ferienwohnung|ferienhaus|unterkunft|gastgeber|vermiet|mietwohnung|mietobjekt|wohnung mieten|wohnungen mieten|immobilien mieten|wohnungen zur miete|apartment|appartement|chalet|holiday home|holiday apartment|holiday rentals|accommodation|rental|rentals|liegenschaft|wohnhaus|immobilienangebot|unterkünfte/i.test(String(title||''));
}


function decodeArchiveSearchLabel(value:string):string {
  return decodeArchiveHtmlAttribute(String(value||'').replace(/<[^>]+>/g,' '))
    .replace(/&quot;/gi,'"').replace(/&#0*39;|&apos;/gi,"'")
    .replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
    .replace(/\s+/g,' ').trim();
}
export function parseSwissNewspaperSearchResults(html:string,queryUrl:string,localityId:string,knownUrls:string[]=[]):Lead[] {
 const normalize=(value:string)=>{try{const u=new URL(value);u.hostname=u.hostname.replace(/^www\./,'');u.hash='';u.searchParams.sort();return u.toString();}catch{return value;}};
 const seen=new Set(knownUrls.map(value=>normalize(value)));
 const leads:Lead[]=[];
 const candidates:Array<{href:string;label:string}>=[];
 // The Swiss newspaper archive can return HTML anchors or RSS item/link records.
 const anchor=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;let match:RegExpExecArray|null;
 while((match=anchor.exec(String(html||'')))!==null){
  const attrs=String(match[1]||'');
  const href=attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const rawHref=href?.[1]??href?.[2]??href?.[3];if(!rawHref)continue;
  candidates.push({href:rawHref,label:String(match[2]||'').replace(/<[^>]*>/g,' ')});
 }
 const items=[...String(html||'').matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
 for(const item of items){
  const body=String(item[1]||'');
  const title=body.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i)?.[1]||'';
  const href=body.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i)?.[1]||'';
  if(href)candidates.push({href:href.trim(),label:title});
 }
 for(const candidate of candidates){
  let target:URL;
  try{target=new URL(decodeArchiveHtmlAttribute(candidate.href.trim()),queryUrl);target.hash='';}catch{continue;}
  if(!['www.e-newspaperarchives.ch','e-newspaperarchives.ch'].includes(target.hostname.toLowerCase()))continue;
  if(target.searchParams.get('a')!=='d'||!target.searchParams.get('d'))continue;
  const documentId=target.searchParams.get('d')||'';
  if(!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/.test(documentId))continue;
  target.searchParams.sort();
  const url=target.toString();
  if(seen.has(normalize(url))||isArchiveSearchListingUrl(url))continue;
  const label=decodeArchiveSearchLabel(String(candidate.label||'')).replace(/\s+/g,' ').trim();
  if(!label||/über die sammlung|about this collection|search results|alle ausgaben|all issues/i.test(label))continue;
  const title='Newspaper article for '+localityId+': '+label;
  leads.push({recordId:stableArchiveId(localityId+'|'+url),locality:localityId,family:'historical_newspapers_and_classifieds',
   title,url,period:'Individual e-newspaperarchives.ch article permalink discovered through public search index. Validate issue date and locality from article text.',
   discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'Copyright varies by newspaper; retain metadata and permitted excerpts only.',
   discoveredFrom:queryUrl,sourceType:'veridian_article_permalink'} as Lead);
  seen.add(normalize(url));
  if(leads.length>=8)break;
 }
 return leads;
}
async function fetchSwissNewspaperSearchBatch(locality:any,knownUrls:Set<string>):Promise<{leads:Lead[];status:string;queryUrl:string}> {
  const name=String(locality.canonicalName||locality.id).trim();
  const archiveSearch=new URL('https://www.e-newspaperarchives.ch/');
  archiveSearch.searchParams.set('a','q');
  archiveSearch.searchParams.set('hs','1');
  archiveSearch.searchParams.set('r','1');
  archiveSearch.searchParams.set('results','1');
  archiveSearch.searchParams.set('txf','txIN');
  archiveSearch.searchParams.set('txq',name);
  archiveSearch.searchParams.set('e','-------de-20--1--img-txIN-------0-----');
  const archiveQueryUrl=archiveSearch.toString();
  const headers={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept':'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8','Accept-Language':'de-CH,de;q=0.9,en;q=0.7'};
  try{
    const homeUrl='https://www.e-newspaperarchives.ch/?l=de';
    const home=await fetch(homeUrl,{headers,signal:AbortSignal.timeout(10000),redirect:'follow'});
    if(!home.ok)return {leads:[],status:'archive_home_http_'+home.status,queryUrl:homeUrl};
    const setCookies=(home.headers as any).getSetCookie?.()||[];
    const cookie=setCookies.map((value:string)=>value.split(';')[0]).filter(Boolean).join('; ');
    const archiveHeaders:any={...headers,'Referer':homeUrl};
    if(cookie)archiveHeaders.Cookie=cookie;
    const response=await fetch(archiveQueryUrl,{headers:archiveHeaders,signal:AbortSignal.timeout(15000),redirect:'follow'});
    if(!response.ok)return {leads:[],status:'archive_search_http_'+response.status,queryUrl:archiveQueryUrl};
    const finalUrl=new URL(response.url);
    if(!['www.e-newspaperarchives.ch','e-newspaperarchives.ch'].includes(finalUrl.hostname.toLowerCase())){
      return {leads:[],status:'archive_redirect_outside_provider',queryUrl:archiveQueryUrl};
    }
    const html=await response.text();
    if(Buffer.byteLength(html,'utf8')>8_000_000)return {leads:[],status:'archive_response_too_large',queryUrl:archiveQueryUrl};
    const leads=parseSwissNewspaperSearchResults(html,archiveQueryUrl,locality.id,[...knownUrls]);
    return {leads,status:leads.length?'article_permalinks_found':'search_no_article_permalinks',queryUrl:archiveQueryUrl};
  }catch(error){
    return {leads:[],status:'archive_error:'+String((error as Error)?.message||error).slice(0,100),queryUrl:archiveQueryUrl};
  }
}

async function fetchOfficialTourismCatalogueSeed(locality:any,knownUrls:Set<string>):Promise<{leads:Lead[];status:string;queryUrl:string}> {
  // No general-purpose search engines: seed only durable, named tourism catalogues.
  // The archive worker immediately fetches these direct catalogue URLs and retains only
  // entries with explicit locality/property evidence.
  const leads:Lead[]=[];const seen=new Set(knownUrls);
  const localityLabel=locality.id==='says'?'Says, GR':locality.canonicalName;
  const portalUrl='https://chalet.myswitzerland.com/ferienwohnung/'+locality.id+'/';
  if(!seen.has(portalUrl)){
    leads.push({recordId:stableArchiveId(locality.id+'|'+portalUrl),locality:locality.id,family:'rental_portals',
      title:'Ferienwohnungen in '+localityLabel+' | Schweiz Tourismus',url:portalUrl,
      period:'Current Switzerland Tourism holiday-rental catalogue for '+localityLabel+'; listing entries are checked against locality evidence.',
      discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',
      discoveredFrom:'deterministic_switzerland_tourism_locality_catalogue',sourceType:'current_tourism_catalogue_seed'} as Lead);
    seen.add(portalUrl);
  }
  if(locality.id==='flims'){
    const flimsUrl='https://shop.flimslaax.com/FlimsLaax/ukv?lang=de';
    if(!seen.has(flimsUrl)){
      leads.push({recordId:stableArchiveId(locality.id+'|'+flimsUrl),locality:locality.id,family:'rental_portals',
        title:'Flims Laax Falera — offizielles Unterkunftsverzeichnis',url:flimsUrl,
        period:'Official Flims Laax Falera accommodation catalogue; only entries explicitly associated with Flims are retained.',
        discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',
        discoveredFrom:'deterministic_official_flims_tourism_catalogue',sourceType:'official_tourism_catalogue_seed'} as Lead);
      seen.add(flimsUrl);
    }
  }
  return {leads,status:leads.length?'seed_added':'seed_already_known',queryUrl:portalUrl};
}

async function fetchCatalogueLeadBatch(locality:any,provider:'e_periodica'|'swisscollections',page:number,known:Set<string>):Promise<{leads:any[];status:string;nextPage:number;queryUrl:string}>{
  // Search for residential/accommodation records, not generic locality references such as maps.
  const term=encodeURIComponent(locality.canonicalName+' Graubünden Ferienwohnung Ferienhaus Unterkunft Vermietung');
  const queryUrl=provider==='e_periodica'
    ?'https://www.e-periodica.ch/search?q='+term+'&page='+page
    :'https://swisscollections.ch/Search/Results?lookfor='+term+'&type=AllFields&limit=50&page='+page;
  try{
    const response=await fetch(queryUrl,{headers:{'User-Agent':'ImmoGR-ArchiveCollector/1.0 (public archival catalogue research)','Accept':'text/html,application/xhtml+xml'},signal:AbortSignal.timeout(10000),redirect:'follow'});
    if(!response.ok)return {leads:[],status:'http_'+response.status,nextPage:1,queryUrl};
    const finalUrl=new URL(response.url);const expected=provider==='e_periodica'?'www.e-periodica.ch':'swisscollections.ch';
    if(finalUrl.hostname!==expected&&!finalUrl.hostname.endsWith('.'+expected))return {leads:[],status:'redirect_outside_catalogue',nextPage:1,queryUrl};
    const html=await response.text();if(Buffer.byteLength(html,'utf8')>5_000_000)return {leads:[],status:'response_too_large',nextPage:1,queryUrl};
    const links=extractArchiveCatalogueLinks(html,queryUrl,provider==='e_periodica'?'/view/':'/Record/').filter(item=>isAccommodationCatalogueRecordTitle(item.title));
    const leads:any[]=[];
    for(const item of links){if(leads.length>=3)break;if(known.has(item.url))continue;
      leads.push({recordId:stableArchiveId(item.url),locality:locality.id,family:provider==='e_periodica'?'e_periodica_discovery':'swisscollections_bibliographic_discovery',title:(provider==='e_periodica'?'E-Periodica record for ':'SwissCollections record for ')+locality.canonicalName+': '+item.title,url:item.url,period:'Public archival catalogue record; locality relevance requires capture validation.',discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',discoveredFrom:queryUrl,sourceType:'public_catalogue_record'});
      known.add(item.url);
    }
    return {leads,status:leads.length?'leads_added':'no_results',nextPage:page>=3?1:page+1,queryUrl};
  }catch(error){return {leads:[],status:'error:'+String((error as Error)?.message||error).slice(0,100),nextPage:1,queryUrl};}
}

async function fetchInternetArchiveLeadBatch(locality:any,page:number,known:Set<string>):Promise<{leads:any[];status:string;nextPage:number;queryUrl:string}>{
  const name=locality.canonicalName;const q='(title:"'+name+'" OR description:"'+name+'") AND (title:"Graubünden" OR description:"Graubünden" OR title:"Switzerland" OR description:"Switzerland")';
  const queryUrl='https://archive.org/advancedsearch.php?q='+encodeURIComponent(q)+'&fl[]=identifier&fl[]=title&fl[]=date&fl[]=mediatype&fl[]=description&rows=20&page='+page+'&output=json';
  try{
    const response=await fetch(queryUrl,{headers:{'User-Agent':'ImmoGR-ArchiveCollector/1.0 (public archive catalogue research)','Accept':'application/json'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)return {leads:[],status:'http_'+response.status,nextPage:1,queryUrl};
    const raw=await response.text();if(Buffer.byteLength(raw,'utf8')>5_000_000)return {leads:[],status:'response_too_large',nextPage:1,queryUrl};
    const period=archivePeriodForLocality(locality.id);const docs=parseInternetArchiveSearchResponse(raw);const leads:any[]=[];
    for(const doc of docs){if(leads.length>=3)break;const evidence=doc.title+' '+doc.description;if(!hasLocalitySignal(locality.id,evidence)||!/(graubünden|graubunden|grisons|switzerland|schweiz)/i.test(evidence))continue;const year=Number(doc.date.match(/(?:19|20)\d{2}/)?.[0]||0);if(year&&(year<period.from||year>period.to))continue;const url='https://archive.org/details/'+encodeURIComponent(doc.identifier);if(known.has(url))continue;leads.push({recordId:stableArchiveId(url),locality:locality.id,family:'internet_archive_discovery',title:'Internet Archive record for '+name+': '+(doc.title||doc.identifier),url,period:'Public digital archive record; locality and regional context require capture validation.',discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',discoveredFrom:queryUrl,sourceType:'public_archive_catalogue_record'});known.add(url);}
    const total=Number(JSON.parse(raw)?.response?.numFound||0);
    return {leads,status:leads.length?'leads_added':total?'no_local_matches':'no_results',nextPage:page>=3?1:page+1,queryUrl};
  }catch(error){return {leads:[],status:'error:'+String((error as Error)?.message||error).slice(0,100),nextPage:1,queryUrl};}
}
async function fetchOpenAlexLeadBatch(locality:any,cursor:string,pages:number,known:Set<string>):Promise<{leads:any[];status:string;nextCursor:string;nextPages:number;queryUrl:string}>{
  const term=locality.canonicalName+' Graubünden Switzerland accommodation history';
  const queryUrl='https://api.openalex.org/works?search='+encodeURIComponent(term)+'&per-page=20&cursor='+encodeURIComponent(cursor||'*');
  try{
    const response=await fetch(queryUrl,{headers:{'User-Agent':'ImmoGR-ArchiveCollector/1.0 (public scholarly catalogue research)','Accept':'application/json'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)return {leads:[],status:'http_'+response.status,nextCursor:'*',nextPages:0,queryUrl};
    const raw=await response.text();if(Buffer.byteLength(raw,'utf8')>5_000_000)return {leads:[],status:'response_too_large',nextCursor:'*',nextPages:0,queryUrl};
    const data=JSON.parse(raw);const period=archivePeriodForLocality(locality.id);const leads:any[]=[];
    for(const item of Array.isArray(data.results)?data.results:[]){if(leads.length>=3)break;const abstract=Object.keys(item.abstract_inverted_index||{}).join(' ');const evidence=String(item.title||'')+' '+abstract;if(!hasLocalitySignal(locality.id,evidence)||!/(graubünden|graubunden|grisons|switzerland|schweiz)/i.test(evidence))continue;const year=Number(item.publication_year||0);if(year&&(year<period.from||year>period.to))continue;const url=String(item.id||'');if(!/^https:\/\/openalex\.org\/W/i.test(url)||known.has(url))continue;leads.push({recordId:stableArchiveId(url),locality:locality.id,family:'openalex_discovery',title:'OpenAlex scholarly record for '+locality.canonicalName+': '+String(item.title||url),url,period:'Scholarly catalogue record; locality and regional context require capture validation.',discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',discoveredFrom:queryUrl,sourceType:'public_scholarly_catalogue_record'});known.add(url);}
    const next=String(data.meta?.next_cursor||'*');const nextPages=pages+1;
    return {leads,status:leads.length?'leads_added':data.results?.length?'no_local_matches':'no_results',nextCursor:nextPages<3&&next!=='*'?next:'*',nextPages:nextPages<3&&next!=='*'?nextPages:0,queryUrl};
  }catch(error){return {leads:[],status:'error:'+String((error as Error)?.message||error).slice(0,100),nextCursor:'*',nextPages:0,queryUrl};}
}
export function parseInternetArchiveSearchResponse(payload:string):Array<{identifier:string;title:string;date:string;mediatype:string;description:string}>{
  let data:any;try{data=JSON.parse(payload);}catch{return [];}
  const docs=Array.isArray(data?.response?.docs)?data.response.docs:[];
  return docs.map((item:any)=>({identifier:String(item.identifier||''),title:String(item.title||''),date:String(item.date||''),mediatype:String(item.mediatype||''),description:(Array.isArray(item.description)?item.description.join(' '):String(item.description||''))})).filter((item:any)=>item.identifier);
}
function waybackSlug(value:string):string{return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function escapeArchiveRegex(value:string):string{return [...value].map(char=>'.*+?^${}()|[]\\'.includes(char)?'\\'+char:char).join('');}
async function discoverNextArchiveSources(requestedLocalityId?:string):Promise<Record<string,unknown>>{
  if(!TOKEN)return {status:'blocked',reason:'IMMOGR_GITHUB_TOKEN_NOT_CONFIGURED'};
  const ref=await apiRequest('/git/ref/heads/main');const parentSha=String(ref?.object?.sha||'');
  if(!/^[a-f0-9]{40}$/i.test(parentSha))throw new Error('INVALID_MAIN_REF');
  const commit=await apiRequest('/git/commits/'+parentSha);const tree=await apiRequest('/git/trees/'+commit.tree.sha+'?recursive=1');
  if(tree.truncated)throw new Error('GITHUB_TREE_TRUNCATED');
  const entries=tree.tree||[];(entries as any).__refSha=parentSha;const inventoryItem=entries.find((item:any)=>item.path===INVENTORY_PATH);
  if(!inventoryItem)return {status:'blocked',reason:'SOURCE_INVENTORY_MISSING'};
  const inventory=JSON.parse(await readExistingBlobFromTree(entries,INVENTORY_PATH));
  const allTargets=ARCHIVE_LOCALITIES.filter(item=>Array.isArray(item.sourceDomains)&&item.sourceDomains.length>0);
  const targets=requestedLocalityId?allTargets.filter(item=>item.id===requestedLocalityId):allTargets;
  if(!targets.length)return {status:'error',reason:requestedLocalityId?'UNKNOWN_LOCALITY_OR_NO_SOURCE_DOMAIN':'NO_VERIFIED_SOURCE_DOMAINS'};
  const cursor=String(inventory.discoveryCursorLocality||'');
  // Strict round-robin: five consecutive localities per tick, so all 45 are revisited every nine ticks.
  const batch=requestedLocalityId?[targets[0]]:selectDiscoveryLocalityBatch(targets,cursor,ARCHIVE_BATCH_SIZE);
  if(!batch.length)return {status:'idle',reason:'NO_VERIFIED_SOURCE_DOMAINS'};
  const known=new Set<string>((inventory.records||[]).map((row:any)=>String(row.url||'')));
  const outcomes:any[]=[];
  for(const locality of batch){
    const domainProfile=locality.sourceDomains?.[0];if(!domainProfile)return {locality:locality.id,domain:'',leads:[],providers:{},ePage:1,sPage:1,iaPage:1,openAlexCursor:'*',openAlexPages:0};
    const domain=String(domainProfile.domain||'').toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,'');
    const slug=waybackSlug(locality.canonicalName);const archiveTerms='archiv|geschichte|history|chronik|brosch|unterkunft|ferien|gastgeber|tourismus|publikation|ferienwohnung|ferienhaus|apartment|chalet|vermiet';
    const urlPattern=domainProfile.localitySpecific?archiveTerms:escapeArchiveRegex(slug);const query=new URL('https://web.archive.org/cdx/search/cdx');
    query.searchParams.set('url',domain+'/*');query.searchParams.set('output','json');query.searchParams.set('fl','original,timestamp,statuscode,mimetype,digest');query.searchParams.append('filter','statuscode:200');query.searchParams.append('filter','mimetype:text/html|application/pdf');query.searchParams.append('filter','original:.*('+urlPattern+').*');query.searchParams.set('collapse','urlkey');query.searchParams.set('limit','80');
    const task=inventory.discoveryTasks?.find((item:any)=>item.locality===locality.id);
    const ePage=Math.max(1,Math.min(3,Number(task?.ePeriodicaNextPage||1)));const sPage=Math.max(1,Math.min(3,Number(task?.swissCollectionsNextPage||1)));const iaPage=Math.max(1,Math.min(3,Number(task?.internetArchiveNextPage||1)));
    const knownLocalityUrls=new Set<string>((inventory.records||[]).filter((row:any)=>row.locality===locality.id).map((row:any)=>String(row.url||'')));
    const [wayback,ePeriodica,swissCollections,internetArchive,swissNewspapers,commonCrawl,swissArchiveCatalogue]=await Promise.all([
      (async()=>{try{const response=await fetch(query.toString(),{headers:{'User-Agent':'ImmoGR-ArchiveCollector/1.0 (public archival index research)','Accept':'application/json'},signal:AbortSignal.timeout(12000)});if(!response.ok)return {leads:[],status:'http_'+response.status};const cdx=parseWaybackCdxResponse(await response.text());const leads:any[]=[];const period=archivePeriodForLocality(locality.id);for(const row of cdx){if(leads.length>=3)break;const year=Number(String(row.timestamp).slice(0,4));if(!Number.isInteger(year)||year<period.from||year>period.to)continue;let original:URL;try{original=new URL(row.original);}catch{continue;}if(original.hostname!==domain&&!original.hostname.endsWith('.'+domain))continue;if(!domainProfile.localitySpecific&&!waybackSlug(original.pathname).includes(slug))continue;const mime=String(row.mimetype||'').toLowerCase();if(!['text/html','application/pdf','application/xhtml+xml'].includes(mime))continue;const snapshot='https://web.archive.org/web/'+row.timestamp+'id_/'+row.original;if(known.has(snapshot)||isArchiveSearchListingUrl(snapshot))continue;leads.push({recordId:stableArchiveId(snapshot),locality:locality.id,family:'wayback_discovery',title:'Wayback snapshot candidate for '+locality.canonicalName+': '+original.pathname.slice(0,180),url:snapshot,period:'Wayback CDX capture '+year,discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',discoveredFrom:'Official municipal domain '+domain,sourceType:'public_archive_snapshot'});known.add(snapshot);}return {leads,status:leads.length?'leads_added':'no_candidates'};}catch(error){return {leads:[],status:'error:'+String((error as Error)?.message||error).slice(0,100)};}})(),
      fetchCatalogueLeadBatch(locality,'e_periodica',ePage,known),
      fetchCatalogueLeadBatch(locality,'swisscollections',sPage,known),
      fetchInternetArchiveLeadBatch(locality,iaPage,known),
      fetchSwissNewspaperSearchBatch(locality,knownLocalityUrls),
      (async()=>{try{const rows=await discoverCommonCrawlCaptures({domain,locality:{id:locality.id,name:locality.canonicalName,aliases:locality.aliases||[]},limit:2});const leads:any[]=[];for(const row of rows){if(row.status!=='metadata_lead'||!row.warcFilename||!row.originalUrl)continue;let original:URL;try{original=new URL(String(row.originalUrl));}catch{continue;}if(original.hostname!==domain&&!original.hostname.endsWith('.'+domain))continue;const year=Number(String(row.timestamp||'').slice(0,4));const period=archivePeriodForLocality(locality.id);if(!Number.isInteger(year)||year<period.from||year>period.to)continue;const url=String(row.archiveUrl||'');if(!url||known.has(url))continue;leads.push({recordId:stableArchiveId(url+String(row.warcOffset)),locality:locality.id,family:'common_crawl',title:'Common Crawl capture '+year+': '+original.pathname.slice(0,160),url,period:'Common Crawl WARC capture '+year,discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',sourceType:'public_archive_snapshot',warcFilename:row.warcFilename,warcOffset:row.warcOffset,warcLength:row.warcLength,originalUrl:row.originalUrl,sourceTimestamp:row.timestamp});known.add(url);}return{leads,status:leads.length?'leads_added':rows.some(x=>x.status==='source_error')?'provider_error':'no_candidates'};}catch(e){return{leads:[],status:'error:'+String((e as Error)?.message||e).slice(0,100)};}})(),
      (async()=>{try{const rows=await discoverSwissArchiveRecords({source:{id:'swiss-archive-catalogue-search',family:'swiss_archive_catalogue',searchUrlTemplates:['https://www.e-manuscripta.ch/search/quick?query={locality}','https://www.e-rara.ch/search/quick?query={locality}','https://www.e-newspaperarchives.ch/?a=search&query={locality}']},locality:{id:locality.id,name:locality.canonicalName,aliases:locality.aliases||[]}});const leads:any[]=[];for(const row of rows){for(const link of row.links||[]){if(!hasLocalitySignal(locality.id,String(link.text||'')+' '+String(link.url||'')))continue;let u:URL;try{u=new URL(link.url);}catch{continue;}if(!['e-manuscripta.ch','e-rara.ch','e-newspaperarchives.ch'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host)))continue;if(isArchiveSearchListingUrl(u.href)||known.has(u.href))continue;leads.push({recordId:stableArchiveId(u.href),locality:locality.id,family:'swiss_archive_catalogue',title:String(link.text||row.pageTitle||'Swiss archive catalogue record').slice(0,240),url:u.href,period:'Swiss archive catalogue discovery',discoveryStatus:'metadata_lead',fullCaptureStatus:'pending',rightsReview:'pending',sourceType:'public_archive_catalogue'});known.add(u.href);if(leads.length>=2)break;}if(leads.length>=2)break;}return{leads,status:leads.length?'leads_added':rows.some(x=>x.status==='source_error')?'provider_error':'no_candidates'};}catch(e){return{leads:[],status:'error:'+String((e as Error)?.message||e).slice(0,100)};}})()
    ]);
    outcomes.push({locality:locality.id,domain,leads:[...wayback.leads,...ePeriodica.leads,...swissCollections.leads,...internetArchive.leads,...swissNewspapers.leads,...commonCrawl.leads,...swissArchiveCatalogue.leads],providers:{wayback:wayback.status,e_periodica:ePeriodica.status,swisscollections:swissCollections.status,internet_archive:internetArchive.status,swiss_newspapers:swissNewspapers.status,common_crawl:commonCrawl.status,swiss_archive_catalogue:swissArchiveCatalogue.status},ePage:ePeriodica.nextPage,sPage:swissCollections.nextPage,iaPage:internetArchive.nextPage});
  }
  const now=new Date().toISOString();inventory.discoveryCursorLocality=batch[batch.length-1].id;inventory.lastDiscoveryAt=now;inventory.discoveryTasks=Array.isArray(inventory.discoveryTasks)?inventory.discoveryTasks:[];
  const added:any[]=[];
  for(const outcome of outcomes){
    const task=inventory.discoveryTasks.find((item:any)=>item.locality===outcome.locality);
    const providerErrors=Object.entries(outcome.providers).filter(([,status]:any)=>/^(?:error|http_|provider_error|archive_home_http_|archive_search_http_|archive_error:|archive_redirect_|archive_response_too_large)/.test(String(status)));
    const providerFamilies:Record<string,string>={wayback:'wayback_discovery',e_periodica:'e_periodica_discovery',swisscollections:'swisscollections_bibliographic_discovery',internet_archive:'internet_archive_discovery',swiss_newspapers:'swiss_newspapers_discovery',common_crawl:'common_crawl',swiss_archive_catalogue:'swiss_archive_catalogue'};
    const leadYieldByProvider=Object.fromEntries(Object.entries(providerFamilies).map(([provider,family])=>[provider,outcome.leads.filter((row:any)=>row.family===family).length]));
    if(task){task.lastProbedAt=now;task.lastWaybackProbedAt=now;task.lastProvider='wayback_e_periodica_swisscollections_internet_archive_swiss_newspapers_common_crawl_swiss_archive_catalogue';task.lastProviderStatuses=outcome.providers;task.leadYieldByProvider=leadYieldByProvider;task.lastStatus=outcome.leads.length?'leads_added':providerErrors.length?'provider_error':'probed_no_candidates';task.lastErrorProviders=providerErrors;task.ePeriodicaNextPage=outcome.ePage;task.swissCollectionsNextPage=outcome.sPage;task.internetArchiveNextPage=outcome.iaPage;task.leadsAdded=Number(task.leadsAdded||0)+outcome.leads.length;}
    else inventory.discoveryTasks.push({locality:outcome.locality,lastProbedAt:now,lastWaybackProbedAt:now,lastProvider:'wayback_e_periodica_swisscollections_internet_archive_swiss_newspapers_common_crawl_swiss_archive_catalogue',lastProviderStatuses:outcome.providers,leadYieldByProvider,lastStatus:outcome.leads.length?'leads_added':providerErrors.length?'provider_error':'probed_no_candidates',lastErrorProviders:providerErrors,ePeriodicaNextPage:outcome.ePage,swissCollectionsNextPage:outcome.sPage,internetArchiveNextPage:outcome.iaPage,leadsAdded:outcome.leads.length});
    for(const lead of outcome.leads){if(!inventory.records.some((row:any)=>row.url===lead.url&&row.locality===lead.locality))added.push(lead);}
  }
  if(added.length)inventory.records=[...(inventory.records||[]),...added];
  const leadYieldByFamily:Record<string,number>={},newLeadsByFamily:Record<string,number>={};for(const row of outcomes.flatMap(x=>x.leads)){const family=String(row.family||'unknown');leadYieldByFamily[family]=(leadYieldByFamily[family]||0)+1;}for(const row of added){const family=String(row.family||'unknown');newLeadsByFamily[family]=(newLeadsByFamily[family]||0)+1;}
  const providerErrorCount=outcomes.reduce((sum,row)=>sum+Object.values(row.providers).filter((status:any)=>/^(?:error|http_|provider_error|archive_home_http_|archive_search_http_|archive_error:|archive_redirect_|archive_response_too_large)/.test(String(status))).length,0);
  const saved=await persistArchiveChanges({parentSha,entries,inventory,updates:{},now,leadUrl:'archive-discovery:'+batch.map(item=>item.id).join(',')});
  return {status:added.length?'leads_added':'probed_no_candidates',localitiesProbed:outcomes.map(x=>x.locality),leadsAdded:added.length,leadYieldByFamily,newLeadsByFamily,providerErrorCount,perLocality:outcomes.map(x=>({locality:x.locality,leads:x.leads.length,providers:x.providers})),commitSha:saved.commitSha};
}

export async function dispatchArchiveScheduledWorkflow():Promise<Record<string,unknown>>{
  if(!TOKEN)return {status:'blocked',reason:'IMMOGR_GITHUB_TOKEN_NOT_CONFIGURED'};
  const url='https://api.github.com/repos/'+REPOSITORY+'/actions/workflows/immogr-archive-collector.yml/dispatches';
  try{
    const response=await fetch(url,{method:'POST',headers:{
      'Authorization':'Bearer '+TOKEN,'Accept':'application/vnd.github+json',
      'X-GitHub-Api-Version':'2022-11-28','User-Agent':'ImmoGR-KeepAlive/1.0'
    },body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(15000)});
    if(response.status!==204){
      const body=(await response.text()).slice(0,500);
      return {status:'error',reason:'GITHUB_WORKFLOW_DISPATCH_'+response.status+':'+body};
    }
    return {status:'dispatched',workflow:'immogr-archive-collector.yml',ref:'main',at:new Date().toISOString()};
  }catch(error){
    return {status:'error',reason:'GITHUB_WORKFLOW_DISPATCH_FAILED:'+String((error as Error)?.message||error).slice(0,220)};
  }
}

export async function runArchiveScheduledCycle():Promise<Record<string,unknown>>{
  let collectionSnapshot:Record<string,any>|null=null;
  const pipeline=await runSixStageSourcePipeline({},{
    discover:async()=>discoverNextArchiveSources(),
    capture:async(discovery:any)=>{
      if(!discovery||!Array.isArray(discovery.localitiesProbed))throw new Error('SOURCE_DISCOVERY_FAILED');
      collectionSnapshot=await runArchiveCollectionCycle(undefined,discovery) as Record<string,any>;
      return collectionSnapshot;
    },
    extract:async(collection:any)=>({
      collection,
      localitiesProcessed:Array.isArray(collection?.localitiesProcessed)?collection.localitiesProcessed:[],
      captured:(Array.isArray(collection?.results)?collection.results:[]).filter((row:any)=>row.status==='captured').map((row:any)=>({locality:row.locality,sourceId:row.sourceId,textExtractionMethod:row.textExtractionMethod,ocrPages:row.ocrPages||0,ocrNeedsReview:Boolean(row.ocrNeedsReview)}))
    }),
    resolveCandidates:async(extracted:any)=>{
      const localityIds:string[]=[...new Set<string>(((extracted?.localitiesProcessed||[]) as unknown[]).map(value=>String(value)).filter(Boolean))];
      const results:Record<string,unknown>[]=[];
      for(const localityId of localityIds)results.push({localityId,...await runArchivePropertyProcessingCycle(localityId)});
      return results;
    },
    qualify:async(processed:any[])=>(processed||[]).map((row:any)=>({...row,qualityStatus:String(row.status||'unknown'),requiresReview:/review|partial|error/i.test(String(row.status||''))})),
    persist:async(qualified:any[],trace:any[])=>({collection:collectionSnapshot,propertyProcessing:qualified,stageTrace:trace,commitReceipts:[collectionSnapshot?.discovery?.commitSha,...(collectionSnapshot?.results||[]).map((row:any)=>row.commitSha),...qualified.map((row:any)=>row.commitSha)].filter(Boolean)})
  });
  const collection=pipeline.persisted?.collection||collectionSnapshot;
  const propertyProcessing=Array.isArray(pipeline.persisted?.propertyProcessing)?pipeline.persisted.propertyProcessing:[];
  const localitiesProcessed=Array.isArray(collection?.localitiesProcessed)?collection.localitiesProcessed:[];
  return {status:pipeline.status==='complete'?'scheduled_cycle_completed':'scheduled_cycle_partial',localitiesProcessed,collection,propertyProcessing,pipeline:{status:pipeline.status,trace:pipeline.trace,persisted:pipeline.persisted}};
}

export async function runArchiveCollectionCycle(requestedLocalityId?:string,precomputedDiscovery?:Record<string,unknown>):Promise<Record<string,unknown>>{
  if(Date.now()<githubRateLimitUntil)return {status:'rate_limited',retryAt:new Date(githubRateLimitUntil).toISOString()};
  if(batchInFlight||propertyProcessingInFlight)return {status:'skipped',reason:batchInFlight?'batch_already_in_flight':'property_processing_in_flight'};
  batchInFlight=true;const started=Date.now();const runId=randomUUID();const results:Record<string,unknown>[]=[];const skipUrls:string[]=[];
  const memory=()=>{const m=process.memoryUsage();return {rssMb:Math.round(m.rss/1048576),heapUsedMb:Math.round(m.heapUsed/1048576),externalMb:Math.round(m.external/1048576)};};
  console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'archive-collector',event:'collection_cycle_started',runId,at:new Date(started).toISOString(),localityCount:LOCALITIES.length,batchSize:ARCHIVE_BATCH_SIZE,budgetMs:ARCHIVE_BATCH_BUDGET_MS,memory:memory()}));
  try{
    let discovery:Record<string,unknown>=precomputedDiscovery||{status:'not_run'};
    if(!precomputedDiscovery){try{discovery=await discoverNextArchiveSources(requestedLocalityId);}catch(error){discovery={status:'error',reason:String((error as Error)?.message||error).slice(0,180)};console.warn('[ImmoGRArchive] archive source discovery failed',discovery.reason);}}
    const localityBatch=requestedLocalityId?[requestedLocalityId]:Array.isArray(discovery.localitiesProbed)?discovery.localitiesProbed.slice(0,ARCHIVE_BATCH_SIZE).map(String):[];
    for(const localityId of localityBatch){
      if(Date.now()-started>=ARCHIVE_BATCH_BUDGET_MS)break;
      // Drain this locality's pending URLs one by one. Failed URLs are skipped for this run.
      while(Date.now()-started<ARCHIVE_BATCH_BUDGET_MS){
        const result=await runArchiveCollectionSingleCycle(skipUrls,runId,localityId);
        const status=String(result.status||'');
        if(status==='idle')break;
        results.push(result);
        if(status==='blocked'||status==='skipped'||status==='rate_limited'||status==='error')break;
      }
      const lastStatus=String(results[results.length-1]?.status||'');
      if(lastStatus==='blocked'||lastStatus==='skipped'||lastStatus==='rate_limited'||lastStatus==='error')break;
    }
    const captured=results.filter(x=>x.status==='captured').length;
    const errors=results.filter(x=>x.status==='source_error'||x.status==='error').length;
    const byLocality:Record<string,number>={};for(const row of results){const loc=String(row.locality||'');if(loc&&row.status==='captured')byLocality[loc]=(byLocality[loc]||0)+1;}
    const report={status:results.length?'batch_completed':'idle',runId,discovery,localitiesProcessed:localityBatch,processed:results.length,captured,errors,byLocality,durationMs:Date.now()-started,results};
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'archive-collector',event:'collection_cycle_completed',runId,status:report.status,discovery,processed:results.length,captured,errors,byLocality,durationMs:report.durationMs,memory:memory()}));
    return report;
  }finally{batchInFlight=false;}
}

const PROPERTY_LOCALITIES = ARCHIVE_LOCALITIES.map(locality=>({id:locality.id,name:locality.canonicalName}));
const PROPERTY_LOCALITIES_PER_CYCLE = 45;
const PROPERTY_EXTRACTION_SOURCE_FAMILIES = new Set([
  'historical_accommodation_catalogues','current_tourism_catalogues','owner_websites','rental_portals','classifieds','owner_supplied_public_exports',
  'historical_newspapers_and_classifieds','historical_municipal_documents','historical_municipal_archives','municipal_and_tourism_archives','public_documents_and_maps',
  'newspaper_archives','periodical_archives','wayback_discovery','wayback_snapshots','internet_archive_discovery','e_periodica_discovery',
  'swisscollections_bibliographic_discovery','swiss_newspapers_discovery','common_crawl','local_associations_and_directories','porta_cultura_discovery'
]);
export function isPropertyExtractionSourceFamily(family:string):boolean { return PROPERTY_EXTRACTION_SOURCE_FAMILIES.has(String(family||'')); }
// Bump to reprocess already-captured text after parser corrections and newly eligible historic source families.
const PROPERTY_EXTRACTION_PARSER_VERSION = 25;
let propertyProcessingCursorLocality = '';
export function selectPropertyProcessingBatch<T extends {id:string}>(localities:T[],cursor:string,limit=PROPERTY_LOCALITIES_PER_CYCLE):T[] {
  if(!localities.length)return [];
  const start=localities.findIndex(item=>item.id===cursor);
  const count=Math.max(1,Math.min(localities.length,Math.floor(Number(limit)||1)));
  return Array.from({length:count},(_,offset)=>localities[(Math.max(-1,start)+1+offset)%localities.length]);
}
export function selectPropertyProcessingLocalities<T extends {id:string}>(localities:T[],cursor:string,requestedLocalityId?:string):T[] {
  if(requestedLocalityId){const selected=localities.find(item=>item.id===requestedLocalityId);return selected?[selected]:[];}
  return selectPropertyProcessingBatch(localities,cursor,PROPERTY_LOCALITIES_PER_CYCLE);
}
function reliableAreaSqmFromQuote(value:string):number|null {
  const quote=String(value||'');
  const matches=[...quote.matchAll(/\b(\d{1,4}(?:[.,]\d+)?)\s*(?:m²|m2|qm)(?=\s|[;,.)]|$)/giu)];
  for(const match of matches){
    const index=Number(match.index||0);
    const before=quote.slice(Math.max(0,index-28),index);
    const after=quote.slice(index+String(match[0]).length,index+String(match[0]).length+32);
    if(/(?:CHF|EUR|USD|GBP)\s*$/i.test(before))continue;
    if(/^\s*(?:\/\s*(?:jahr|year|monat|month)|per\s*m²|pro\s*m²)/i.test(after))continue;
    return Number(String(match[1]).replace(',','.'));
  }
  return null;
}
function normalizePropertyIdentity(value:string):string {
  return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
export function extractArchivedRentalCandidates(doc:any,locality:{id:string;name:string},text:string,now:string):any[] {
  const family=String(doc.sourceFamily||'');
  if(!isPropertyExtractionSourceFamily(family))return [];
  if(String(doc.localityId||'')!==locality.id&&!normalizePropertyIdentity(text.slice(0,18000)).includes(normalizePropertyIdentity(locality.name)))return [];
  const documentTitle=String(doc.title||'');
  if(/budget|steuer|finanz|jahresrechnung|finanzplan|gemeindeversammlung|ortsplan|landkarte|\bmap\b|reglement|gesetz/i.test(documentTitle))return [];
  const documentLocalityContext=hasLocalitySignal(locality.id,[doc.title,doc.publisherTitle,doc.url,text.slice(0,2500)].filter(Boolean).join(' '));
  const regionalManual=family==='owner_supplied_public_exports'?/guide|sommer|winter|region|brosch|sales[_ -]?manual/i.test(documentTitle):family==='historical_accommodation_catalogues'?!documentLocalityContext:family==='rental_portals'||family==='current_tourism_catalogues'&&(inferLocalityFromText([doc.title,doc.url,text.slice(0,18000)].filter(Boolean).join(' '))!==locality.id||/guide|sommer|winter|regional|directory|unterkunftsverzeichnis|gastgeberverzeichnis/i.test(documentTitle));
  const rows:any[]=[...text.matchAll(/(?:^|\n)\s*(\d{1,3})[.)]\s*([^\n—–-]{2,90}?)\s*[—–-]\s*([^\n]{8,600})/g)];
  if(family==='rental_portals'){
    const seenRentalRows=new Set(rows.map((match:any)=>normalizePropertyIdentity(String(match[2]||''))));
    const lines=text.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    let previousRentPriceIndex=-1;
    for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
      if(!/(?:CHF\s*[\d'’.,]+|zu vermieten|mietpreis|miete\s+(?:pro|per)|per\s+week|pro\s+woche|per\s+month|pro\s+monat)/i.test(lines[lineIndex]))continue;
      if(/m²\s*\/\s*jahr|per\s*m²/i.test(lines[lineIndex]))continue;
      const contextStart=Math.max(previousRentPriceIndex+1,lineIndex-8);
      const contextLines=lines.slice(contextStart,Math.min(lines.length,lineIndex+4));
      previousRentPriceIndex=lineIndex;
      const quote=documentTitle+' — '+contextLines.join(' — ');
      if(quote.length>1800||!/(?:wohnung|zimmer|apartment|appartement|haus|chalet|ferienwohnung|ferienhaus|mietobjekt|studio|holiday rentals|ferienwohnungen)/i.test(quote))continue;
      // A regional catalogue title may mention several villages (e.g. Flims-Laax-Falera).
      // Accept a listing only when its own nearby block names this locality, unless the
      // source URL itself is a locality-specific page such as /ferienwohnung/flims/.
      const localityContext=lines.slice(contextStart,lineIndex+1).join(' ');
      if(!hasLocalitySignal(locality.id,localityContext)&&!hasLocalitySignal(locality.id,String(doc.url||'')))continue;
      const postalMatches=[...contextLines.join(' ').matchAll(/\b\d{4}\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß/-]+/g)];
      const localPostalMatch=postalMatches.find((match:any)=>{
        const town=String(match[0]||'');const inferred=inferLocalityFromText(town);
        return inferred?inferred===locality.id:hasLocalitySignal(locality.id,town);
      });
      if(postalMatches.length&&!localPostalMatch)continue;
      const contextText=contextLines.join(' ');
      const streetMatches=[...contextText.matchAll(/((?:Via\s+)?[A-ZÄÖÜ][A-Za-zÄÖÜäöüß'’.-]*(?:\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß'’.-]+){0,2}(?:\s+\d+[A-Za-z]?)?,\s*\d{4}\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß/-]+)/gi)];
      const street=streetMatches.find((match:any)=>! /^(?:CHF|EUR|USD|GBP)\s/i.test(String(match[0]||'')));
      const address=street?.[0]||localPostalMatch?.[0]||'';
      const room=quote.match(/\b\d+(?:[.,]\d+)?\s*(?:zimmer|rooms?)\b/i);
      const areaLine=contextLines.find((line:string)=>/(?:zimmer|wohnung|penthouse|maisonette|studio|apartment)/i.test(line)&&reliableAreaSqmFromQuote(line)!=null);
      const areaSqm=areaLine?reliableAreaSqmFromQuote(areaLine):null;
      const detailLine=[...contextLines].reverse().find((line:string)=>/^mehr erfahren über:/i.test(line));
      const detailName=detailLine?detailLine.replace(/^mehr erfahren über:\s*/i,'').trim():'';
      if(!detailName&&!street&&!(localPostalMatch&&room))continue;
      const title=detailName&&!address?detailName:address?(room?.[0]||'Wohnung')+(areaSqm!=null?' · '+areaSqm+' m²':'')+' — '+address:detailName;
      if(!title)continue;
      const key=normalizePropertyIdentity(title);if(seenRentalRows.has(key))continue;
      rows.push([null,null,title,quote]);seenRentalRows.add(key);
    }
  }
  // Historic accommodation directories are not consistently OCR'd: some use a numbered
  // title line followed by owner/address/specification lines instead of "Name — details".
  // Restrict this fallback to directory-like sources, never generic bibliographic records.
  const directoryLike=family==='historical_accommodation_catalogues'||family==='rental_portals'||/unterkunft|ferienwohnung|ferienhaus|accommodation|gastgeber|holiday[- ]?(?:home|apartment)/i.test(documentTitle);
  if(directoryLike){
    const seenLines=new Set(rows.map((match:any)=>String(match[2]||'').trim().toLowerCase()));
    const lines=text.split(/(?:\\n|\r?\n)/).map(value=>value.trim()).filter(Boolean);
    for(let index=0;index<lines.length;index++){
      const numbered=lines[index].match(/^\s*(\d{1,3})[.)]\s+(.{3,120}?)\s*$/);
      if(!numbered)continue;
      const raw=numbered[2].trim();
      const split=raw.match(/^(.{2,90}?)\s*(?:[—–-]|[;|]|\t)\s*(.{8,500})$/);
      const title=String(split?.[1]||raw).replace(/[,:;]+$/,'').trim();
      if(title.length<3||seenLines.has(title.toLowerCase())||/^(?:inhalt|seite|index|register|unterkünfte|ferienwohnungen|hotels?)$/i.test(title))continue;
      const detailLines=split?.[2]?[split[2]]:[];
      if(!detailLines.length){
        for(let next=index+1;next<Math.min(lines.length,index+7);next++){
          if(/^\s*\d{1,3}[.)]\s+/.test(lines[next]))break;
          if(lines[next].length<=500)detailLines.push(lines[next]);
        }
      }
      const detail=detailLines.join(' — ').trim();
      if(!detail)continue;
      rows.push([null,numbered[1],title,detail]);
      seenLines.add(title.toLowerCase());
    }
  }
  if(isPropertyExtractionSourceFamily(family)){
    const known=new Set(rows.map((match:any)=>String(match[2]||'').trim().toLowerCase()));
    const lines=text.split(/(?:\\n|\r?\n)/).map(value=>value.trim()).filter(Boolean);
    for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
      const line=lines[lineIndex];
      const codedRow=line.match(/^\s*[A-Za-z]\s+(.{3,90}?)(?:,\s*|$)/);
      const explicitResidential=/ferienwohnung|ferienhaus|holiday apartment|holiday home|apartment|appartement|chalet|studio|walserhaus/i.test(line);
      const nonProperty=/mögliche belegung|zimmer\/wohnung|zum erreichen|kategorien\s+1\s+bis\s+5|musskriterien|café|restaurant|bar|museum|info@/i.test(line);
      if(line.length<12||line.length>600||!explicitResidential||nonProperty)continue;
      const blockLines=[line];
      for(let nextIndex=lineIndex+1;nextIndex<Math.min(lines.length,lineIndex+9);nextIndex++){
        const next=lines[nextIndex];
        if(/^details\b/i.test(next))break;
        if(/ferienwohnung|ferienhaus|holiday apartment|holiday home|apartment|appartement|chalet|studio|walserhaus/i.test(next)||/^\s*[A-Za-z]\s+[A-Z][A-Za-z]/.test(next))break;
        blockLines.push(next);
      }
      const quote=blockLines.join(' — ');
      const blockHasLocality=hasLocalitySignal(locality.id,quote);
      if(regionalManual&&!blockHasLocality)continue;
      const titleSource=codedRow?.[1]||line.split(/[—–:|,]/)[0];
      const title=titleSource.replace(/&#0*39;/g,"'").replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/^[-•*\d.)\s]+/,'').trim().slice(0,90);
      if(!title||/^(?:ferienwohnung(?:en)?|ferienhaus(?:er)?|holiday apartments?|holiday homes?|apartments?|appartements?|studios?|chalet|walserhaus)$/i.test(title))continue;
      if(title.length>=3&&!known.has(title.toLowerCase())){rows.push([null,null,title,quote]);known.add(title.toLowerCase());}
    }
  }
  return rows.flatMap((match:any)=>{
    const title=String(match[2]||'').trim().replace(/[,:;]+$/,'');
    const quote=(title+' — '+String(match[3]||'').trim()).replace(/\s+/g,' ');
    if(regionalManual&&!hasLocalitySignal(locality.id,quote))return [];
    if(family==='current_tourism_catalogues'){
      const explicitUnitTitle=/ferienwohnung|ferienhaus|holiday apartment|holiday home|apartment|appartement|chalet|studio|walserhaus/i.test(title);
      const selfContainedQuote=/self[- ]contained\s+(?:ferienwohnung|apartment|appartement|studio)|(?:ferienwohnung|ferienhaus|holiday apartment|holiday home|apartment|appartement|studio|chalet|walserhaus)\s+[A-Z]/i.test(quote);
      const hotelOrGroupTitle=/hotel|guest\s*house|guesthouse|pension|gasthof|gasthaus|hostel|camping|café|restaurant|bar/i.test(title);
      const genericListing=/mögliche belegung|zimmer\/wohnung|zum erreichen|kategorien\s+1\s+bis\s+5|musskriterien|info@|^café$|^(?:ferienwohnungen?|ferienhäuser?|holiday apartments?|holiday homes?|apartments?|appartements?|studios?|chalet|walserhaus)$/i.test(title);
      if((!explicitUnitTitle&&!selfContainedQuote)||(hotelOrGroupTitle&&!explicitUnitTitle&&!selfContainedQuote)||genericListing)return [];
    }
    if(family==='owner_supplied_public_exports'&&!/ferienwohnung|ferienhaus|unterkunft|gastgeber|apartment|appartement|wohnung|chalet/i.test(quote))return [];
    if(title.length<2||(!/ferienwohnung|ferienhaus|unterkunft|gastgeber|vermiet(?:ung|et)|zu vermieten|mietwohnung|mietobjekt|apartment|appartement|wohnung|chalet|walserhaus|studio|holiday|rental|zimmer|wohnhaus|liegenschaft/i.test(quote)&&!['historical_accommodation_catalogues','current_tourism_catalogues'].includes(family)))return [];
    const dateText=[doc.publishedAt,doc.sourcePeriod,doc.title,quote,text.slice(0,2500)].filter(Boolean).join(' ');
    const years=[...dateText.matchAll(/\b(?:19|20)\d{2}\b/g)].map((item:any)=>Number(item[0])).filter((year:number)=>year>=2006&&year<=2026);
    if(family==='owner_supplied_public_exports'&&!years.length)return [];
    const year=years[0]||null;
    const rooms=quote.match(/(?:\b(\d+(?:[.,]\d+)?)\s*(?:zimmer|rooms?|pièces?|pieces?|camere)\b|\b(?:zimmer|rooms?|pièces?|pieces?|camere)\s*(\d+(?:[.,]\d+)?))/i);
    const areaSqm=reliableAreaSqmFromQuote(quote);
    const map=quote.match(/\bmap\s*([A-Z]\d{1,2})\b/i);
    const unitType=/wohnung|apartment|appartement|studio/i.test(quote)?'apartment':/chalet/i.test(quote)?'chalet':/walserhaus|haus|house/i.test(quote)?'house':/hotel\\s*(?:zimmer|room)|(?:einzel|doppel|gäste)zimmer|guest\s+room|single\s+room|double\s+room|room\s+only/i.test(quote)?'room':'unknown';
    // Restrict contact/address extraction to this listing, stopping before the next accommodation entry.
    const titleOffset=quote.toLowerCase().indexOf(title.toLowerCase());
    const rawAfterTitle=titleOffset>=0?quote.slice(titleOffset+title.length):quote;
    const afterTitleTrimmed=rawAfterTitle.replace(/^[\s—–;|•*]+/,'');
    const repeatedTitle=titleOffset>=0&&normalizePropertyIdentity(afterTitleTrimmed.slice(0,title.length))===normalizePropertyIdentity(title);
    const listingText=repeatedTitle?afterTitleTrimmed.slice(title.length).replace(/^[\s—–;|•*]+/,''):afterTitleTrimmed;
    const boundaryPattern=/(?:^|[—–;|]\s*)(?:hotels?\s+in|hotel|pension|gasthof|gasthaus|hostel|restaurant|café|bar|ferienwohnung|ferienhaus|chalet|studio|apartment|appartement|walserhaus)\s+[A-ZÄÖÜ]/gi;
    let nextListing:RegExpExecArray|null=null;
    let boundaryMatch:RegExpExecArray|null;
    while((boundaryMatch=boundaryPattern.exec(listingText))!==null){
      const nextTitle=String(boundaryMatch[0]).replace(/^[—–;|]\s*/,'').trim();
      if(normalizePropertyIdentity(nextTitle)===normalizePropertyIdentity(title)){continue;}
      nextListing=boundaryMatch;break;
    }
    const detailText=listingText.slice(0,nextListing?nextListing.index:listingText.length).trim();
    const detailQuote=titleOffset>=0?[quote.slice(0,titleOffset+title.length),detailText].filter(Boolean).join(' — '):quote;
    const addressParts=detailQuote.split(/[,;—–|]/).map(value=>value.trim()).filter(Boolean);
    const localityPartIndex=addressParts.reduce((found,value,index)=>value.toLowerCase().includes(locality.name.toLowerCase())?index:found,-1);
    const addressPartPattern=/^[\p{L}][\p{L}\p{N}.'’/-]*(?:\s+[\p{L}][\p{L}\p{N}.'’/-]*){0,3}\s+\d{1,4}[A-Za-z]?$/u;
    const isAddressPart=(value:string)=>addressPartPattern.test(value)&&! /^(?:CHF|EUR|USD|GBP)\s|^(?:rooms?|zimmer|beds?|betten|guests?|persons?|people|sleeping|capacity|places|plätze|contact|address|adresse|kontakt|tel|telephone|phone|fax|map|karte)\b/i.test(value);
    const samePartAddress=localityPartIndex>=0&&isAddressPart(addressParts[localityPartIndex])?addressParts[localityPartIndex]:null;
    const addressBefore=localityPartIndex>=0?addressParts.slice(0,localityPartIndex).reverse().find(isAddressPart):null;
    const addressAfter=localityPartIndex>=0?addressParts.slice(localityPartIndex+1).find(isAddressPart):null;
    const addressCandidate=samePartAddress||addressBefore||addressAfter||null;
    const localityLabel=localityPartIndex>=0?addressParts[localityPartIndex]:locality.name;
    const address=addressCandidate?(samePartAddress?addressCandidate:addressCandidate+', '+localityLabel):null;
    const historicalSource=/historical|newspaper|periodical|wayback|internet_archive|e_periodica|swisscollections|porta_cultura|common_crawl/i.test(family)||(family==='owner_supplied_public_exports'&&Boolean(year));
    const contactRole=historicalSource?'Historical public-source contact; ownership and current status unverified':'Public listing contact; legal ownership unverified';
    const directness=historicalSource?'historical_public_listing':'public_listing';
    const contacts:any[]=[];
    // Keep the host's postal address distinct from the rental unit's physical address.
    const contactAddressMatch=detailQuote.match(/\b(?:contact\s+address|kontaktadresse|postal\s+address|adresse\s+des\s+gastgebers)\s*:?\s*([^;|]+?)(?=\s*(?:;|[|]|$))/i);
    const contactAddressRaw=String(contactAddressMatch?.[1]||'').trim();
    const contactAddress=contactAddressRaw&&!/^(?:null|none|unknown|n\/?a|not\s+(?:stated|available))$/i.test(contactAddressRaw)?contactAddressRaw:null;
    const contactNameSegment=listingText.split(/;\s*(?:map|karte|contact\s+address|kontaktadresse|postal\s+address|telephone|telefon|tel\.?|type|rooms?|zimmer|area|fläche|beds?|betten)\b/i)[0]
      .replace(/^[\s—–;|•*]+/,'').trim();
    const contactName=/^[\p{L}][\p{L}.'’ -]{2,80}$/u.test(contactNameSegment)&&!/(?:apartment|appartement|ferienwohnung|ferienhaus|chalet|studio|wohnung|house|zimmer)/i.test(contactNameSegment)?contactNameSegment:null;
    const roles:any[]=contactName||contactAddress?[{name:contactName,role:'Historical catalogue contact; legal ownership unverified',confidence:'medium',contactAddress,evidenceIds:[doc.documentId].filter(Boolean)}]:[];
    for(const match of detailQuote.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)){
      const value=String(match[0]).toLowerCase();
      if(!contacts.some(item=>item.type==='email'&&item.value===value))contacts.push({type:'email',value,role:contactRole,directness});
    }
    for(const match of detailQuote.matchAll(/(?:\+41\s*(?:\(0\)\s*)?\d{2}\s*\d{3}\s*\d{2}\s*\d{2}|0\d{2}\s*\d{3}\s*\d{2}\s*\d{2})/g)){
      const value=String(match[0]).replace(/\s+/g,' ').trim();
      const digits=value.replace(/\D/g,'');
      if(!contacts.some(item=>(item.type==='phone'||item.type==='telephone')&&String(item.value||'').replace(/\D/g,'')===digits))contacts.push({type:'phone',value,role:contactRole,directness});
    }
    // The mission targets independent residential units, not hotel rooms, beds, or shared WG rooms.
    if(unitType==='room'||/\bwg[-\s]?zimmer\b|zimmer in einer wohngemeinschaft|wg[-\s]?room/i.test(detailQuote))return [];
    const propertyId='rental-'+createHash('sha256').update([locality.id,doc.documentId||doc.url,normalizePropertyIdentity(title),map?map[1]:'',rooms?(rooms[1]||rooms[2]).replace(',','.'): '',areaSqm??''].join('|')).digest('hex').slice(0,18);
    return [{propertyId,localityId:locality.id,displayName:title,unitType,address,aliases:[],roles,
      description:'Historical accommodation catalogue candidate; exact unit identity, address and rental period require review.',
      rentalEpisodes:year?[{from:String(year),to:null,format:'catalogue publication; exact rental dates unverified',evidenceIds:[doc.documentId].filter(Boolean)}]:[],
      contacts,mapReference:map?map[1]:null,rooms:rooms?Number((rooms[1]||rooms[2]).replace(',','.')):null,areaSqm,
      evidence:[{sourceId:doc.sourceId||'',documentId:doc.documentId||'',url:doc.url||'',title:doc.title||'',entry:title,quote:detailQuote.slice(0,500),publishedAt:doc.publishedAt||null,retrievedAt:doc.retrievedAt||now,confidence:'medium'}],
      status:'needs_review',updatedAt:now,extraction:{method:'scheduled_archive_catalogue_parser',sourceFamily:family,publicationYear:year}}];
  });
}
export function reconcileUnitType(existing:string,candidate:string):string { return existing&&existing!=='unknown'?existing:(candidate||existing||'unknown'); }


export function dedupeRentalPortalPropertyRecords(records:any[]):any[] {
 const normalized=(Array.isArray(records)?records:[]).map((raw:any)=>{
  const property={...raw};
  const quotes=(property.evidence||[]).map((item:any)=>String(item.quote||'')).filter(Boolean);
  const evidencedArea=reliableAreaSqmFromQuote(quotes.join(' — '));
  if(evidencedArea!=null)property.areaSqm=evidencedArea;
  else if(/(?:CHF|EUR|USD|GBP)\s*\d[\d'’.,]*\s*m²\s*\/\s*(?:jahr|year)/i.test(quotes.join(' ')))property.areaSqm=null;
  return property;
 });
 return preserveAllPropertyCards(normalized);
}

export function isValidCurrentTourismPropertyRecord(property:any,localityId:string):boolean {
  const sourceFamily=String(property?.extraction?.sourceFamily||'');
  const generated=String(property?.extraction?.method||'')==='scheduled_archive_catalogue_parser';
  if(!generated&&sourceFamily!=='current_tourism_catalogues')return true;
  const title=String(property.displayName||'');
  const evidence=Array.isArray(property.evidence)?property.evidence:[];
  const explicitTitle=/^(?:ferienwohnung|ferienhaus|ferienstudio|holiday apartment|holiday home|apartment|appartement|chalet|studio)\s+\S/i.test(title)||/\b(?:walserhaus|chalet|appartement|apartments?|apartment)\s*\d*$/i.test(title);
  const explicitSelfContained=evidence.some((item:any)=>/(?:ferienwohnung|ferienhaus|holiday apartment|holiday home|apartment|appartement|chalet|studio|walserhaus)\s+(?!in\b|im\b|am\b|auf\b|an\b|der\b|die\b|das\b|den\b|dem\b|zur\b|zum\b)[A-ZÄÖÜ][A-Za-zÄÖÜäöüß0-9'’_-]{2,}/iu.test(String(item.quote||''))||/self[- ]contained\s+(?:ferienwohnung|apartment|appartement|studio)/i.test(String(item.quote||'')));
  const generic=/mögliche belegung|zimmer\/wohnung|zum erreichen|kategorien\s+1\s+bis\s+5|musskriterien|info@|^café$|^(?:hotels?|ferienwohnungen?|ferienhäuser?|holiday apartments?|holiday homes?|apartments?|appartements?|studios?|chalet|walserhaus|anzeige|fertig|liste schliessen karte|transport\s*&\s*aufenthalt|navigationsmenü anzeigen|wg-zimmer zur miete|mehr erfahren(?: über)?|\d+\s+kinder|mietobjekt in .+|wohnung mieten(?: in .+)?|wohnung\s*[—-]\s*\d{4}.*|wohnungen? zur miete(?: in .+)?|immobilien auf der karte anzeigen.*|durchstöbern sie alle mietangebote.*|der mittlere mietpreis.*|(?:malans|grüsch) gr?\s*\(\d{4}\).*|grüsch\s*[-–—]\s*wohnungen zur miete|[A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]+(?:\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]+)?\s*\(\d{4}\)(?:\s*[-–—].*)?)$/i.test(title)||/\b20\d{2}\b/i.test(title);
  const groupTitle=/hotel|guest\s*house|guesthouse|pension|gasthof|gasthaus|hostel|camping|café|restaurant|bar/i.test(title);
  const localityEvidence=evidence.some((item:any)=>hasLocalitySignal(localityId,[item.title,item.url,item.quote].filter(Boolean).join(' ')));
  const residentialEvidence=evidence.some((item:any)=>/(?:ferienwohnung|ferienhaus|ferienstudio|holiday apartment|holiday home|apartment|appartement|wohnung|wohnhaus|chalet|walserhaus|mietwohnung|mietobjekt|zu vermieten|vermietung|rental|unterkunft|gastgeberverzeichnis|accommodation directory|studio apartment)/i.test(String(item.quote||'')+' '+String(item.title||'')));
  const rentalPriceEvidence=evidence.some((item:any)=>/(?:CHF\s*[\d'’.,]+|pro\s+woche|per\s+week|pro\s+nacht|per\s+night|pro\s+monat|per\s+month|verfügbarkeit|availability)/i.test(String(item.quote||'')));
  const addressOrContact=Boolean(property.address)||rentalPriceEvidence||evidence.some((item:any)=>/(?:\+41|\b\d{4}\s+[A-ZÄÖÜ]|strasse|straße|str\.|weg\s+\d|gasse|platz)/i.test(String(item.quote||'')));
  if(generated&&(!localityEvidence||!residentialEvidence||(!explicitTitle&&!explicitSelfContained&&!addressOrContact)))return false;
  return property.unitType!=='room'&&!generic&&(explicitTitle||explicitSelfContained||generated&&addressOrContact)&&(!groupTitle||explicitTitle||explicitSelfContained)&&localityEvidence;
}

/** Process already captured locality documents into evidence-linked rental candidates. */
/** Owner-triggered search: discover sources for this locality, capture queued documents, then extract property evidence. */
export async function runArchiveSearchCycle(localityId:string):Promise<Record<string,unknown>> {
 if(!PROPERTY_LOCALITIES.some(item=>item.id===localityId))return {status:'error',reason:'UNKNOWN_LOCALITY',localityId};
 const sourceCollection=await runArchiveCollectionCycle(localityId);
 if(sourceCollection.status==='rate_limited'||sourceCollection.status==='skipped'||sourceCollection.status==='blocked')return {status:String(sourceCollection.status),reason:String(sourceCollection.reason||''),localityId,sourceCollection};
 const processing=await runArchivePropertyProcessingCycle(localityId);
 return {...processing,mode:'locality_source_discovery_capture_and_extraction',sourceCollection};
}
export async function runArchivePropertyProcessingCycle(requestedLocalityId?:string):Promise<Record<string,unknown>> {
  if(requestedLocalityId&&!PROPERTY_LOCALITIES.some(item=>item.id===requestedLocalityId))return {status:'error',reason:'UNKNOWN_LOCALITY',localityId:requestedLocalityId};
  if(Date.now()<githubRateLimitUntil)return {status:'rate_limited',retryAt:new Date(githubRateLimitUntil).toISOString()};
  if(batchInFlight||propertyProcessingInFlight)return {status:'skipped',reason:batchInFlight?'archive_collection_in_flight':'property_processing_in_flight',localityId:requestedLocalityId||null};
  propertyProcessingInFlight=true;
  try{return await runArchivePropertyProcessingCycleUnlocked(requestedLocalityId);}
  finally{propertyProcessingInFlight=false;}
}

async function runArchivePropertyProcessingCycleUnlocked(requestedLocalityId?:string):Promise<Record<string,unknown>> {
  if(!TOKEN)return {status:'blocked',reason:'IMMOGR_GITHUB_TOKEN_NOT_CONFIGURED'};
  const now=new Date().toISOString();
  const runId=randomUUID();
  const started=Date.now();
  const memory=()=>{const m=process.memoryUsage();return {rssMb:Math.round(m.rss/1048576),heapUsedMb:Math.round(m.heapUsed/1048576),externalMb:Math.round(m.external/1048576),blobCacheEntries:blobTextCache.size,blobCacheMb:Math.round(blobTextCacheBytes/1048576*100)/100};};
  console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'processing_cycle_started',runId,at:now,localityCount:PROPERTY_LOCALITIES.length,localitiesPerCycle:PROPERTY_LOCALITIES_PER_CYCLE,cursor:propertyProcessingCursorLocality||null,memory:memory()}));
  const ref=await apiRequest('/git/ref/heads/main');
  const parentSha=String(ref?.object?.sha||'');
  if(!/^[a-f0-9]{40}$/i.test(parentSha))throw new Error('INVALID_MAIN_REF');
  const commit=await apiRequest('/git/commits/'+parentSha);
  const tree=await apiRequest('/git/trees/'+commit.tree.sha+'?recursive=1');
  if(tree.truncated)throw new Error('GITHUB_TREE_TRUNCATED');
  const entries=tree.tree||[];
  const inventory=JSON.parse(await readExistingBlobFromTree(entries,INVENTORY_PATH)||'{}');
  const updates:Record<string,any>={},byLocality:Record<string,any>={};
  const savedPropertyCursor=String(inventory.propertyProcessingCursorLocality||propertyProcessingCursorLocality||'');
  const localityBatch=selectPropertyProcessingLocalities(PROPERTY_LOCALITIES,savedPropertyCursor,requestedLocalityId);
  console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'archive_snapshot_loaded',runId,commitSha:parentSha,treeEntries:entries.length,archiveTreeEntries:entries.filter((item:any)=>String(item.path||'').startsWith(ARCHIVE_ROOT_PATH)).length,selectedLocalities:localityBatch.map(item=>item.id),memory:memory()}));
  for(const locality of localityBatch){
    const localityStarted=Date.now();
    const base='data/immogr/archive/'+locality.id;
    const storedProperties=parseJsonl(await readExistingBlobFromTree(entries,base+'/properties.jsonl')||'');
    const manifestBefore=JSON.parse(await readExistingBlobFromTree(entries,base+'/manifest.json')||'{}');
    const documentExtractionState={...(manifestBefore.processing?.documentExtraction||{})};
    let extractionStateChanged=false,skippedUnchangedDocuments=0;
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'locality_processing_started',runId,localityId:locality.id,localityName:locality.name,savedCardsLoaded:storedProperties.length,memory:memory()}));
    const storedDocs=parseJsonl(await readExistingBlobFromTree(entries,base+'/documents.jsonl')||'');
    const docs:any[]=[];const removedDocs:any[]=[];const manualReviewSourceIds=new Set<string>();const extractedTextByDocumentId=new Map<string,string>();
    for(const doc of storedDocs){
      let extractedText=String(doc.extractedText||'');
      const metadataEvidence=[doc.title,doc.publisherTitle,archiveUrlEvidence(doc.url||doc.sourceUrl),doc.period,doc.sourcePeriod,doc.publishedAt].filter(Boolean).join(' ');
      if(String(doc.sourceFamily||'')==='e_periodica_discovery'&&isEPeriodicaBoilerplateText(extractedText)&&hasLocalitySignal(locality.id,[metadataEvidence,extractedText].join(' ')))manualReviewSourceIds.add(String(doc.sourceId||''));
      const metadataAlreadyRejects=isArchiveJunkTitle(String(doc.title||''))||isArchiveJunkTitle(String(doc.publisherTitle||''))||isArchiveSearchListingUrl(doc.url||doc.sourceUrl)||isOutsideArchivePeriod(locality.id,metadataEvidence);
      if(!metadataAlreadyRejects&&!hasLocalitySignal(locality.id,metadataEvidence)&&!extractedText&&doc.textPath){
        extractedText=await readExistingBlobFromTree(entries,String(doc.textPath)).catch(()=> '');
      }
      if(isArchiveJunkDocument({...doc,extractedText},locality.id))removedDocs.push(doc);
      else {docs.push(doc);if(extractedText)extractedTextByDocumentId.set(String(doc.documentId||''),extractedText);}
    }
    const manualDocs=await readManualUploadDocuments(locality.id);
    const allDocs=[...docs,...manualDocs];
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'locality_archive_loaded',runId,localityId:locality.id,sourceDocuments:storedDocs.length,retainedDocuments:docs.length,removedDocuments:removedDocs.length,manualDocuments:manualDocs.length,properties:storedProperties.length,documentTextChars:docs.reduce((sum:number,doc:any)=>sum+String(doc.extractedText||'').length,0),memory:memory()}));
    // Never filter or deduplicate previously saved cards. They remain in the inventory even when validation changes.
    const properties=preserveAllPropertyCards(storedProperties);
    const byId=new Map<string,any>(properties.map((item:any)=>[String(item.propertyId),item]));
    let extracted=0,added=0,updated=0,deduplicated=0;
    for(const doc of allDocs){
      if(!isPropertyExtractionSourceFamily(String(doc.sourceFamily||'')))continue;
      const documentId=String(doc.documentId||doc.sourceId||'');
      const knownTextSha=String(doc.textSha256||'');
      const priorExtraction=documentExtractionState[documentId];
      if(priorExtraction?.parserVersion===PROPERTY_EXTRACTION_PARSER_VERSION&&knownTextSha&&priorExtraction.textSha256===knownTextSha){skippedUnchangedDocuments++;continue;}
      let text=String(doc.extractedText||extractedTextByDocumentId.get(documentId)||'');
      if(!text&&doc.textPath)text=await readExistingBlobFromTree(entries,String(doc.textPath)).catch(()=> '');
      if(!text)continue;
      const textSha256=knownTextSha||createHash('sha256').update(text).digest('hex');
      if(priorExtraction?.parserVersion===PROPERTY_EXTRACTION_PARSER_VERSION&&priorExtraction.textSha256===textSha256){skippedUnchangedDocuments++;continue;}
      const documentCandidates=extractArchivedRentalCandidates(doc,locality,text,now);
      documentExtractionState[documentId]={parserVersion:PROPERTY_EXTRACTION_PARSER_VERSION,textSha256,candidateCount:documentCandidates.length,processedAt:now};
      extractionStateChanged=true;
      console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'document_extraction_completed',runId,localityId:locality.id,documentId:doc.documentId||null,sourceId:doc.sourceId||null,sourceFamily:doc.sourceFamily||'unknown',title:String(doc.title||'').slice(0,180),textChars:text.length,pageCount:Number(doc.pageCount||0),candidateCount:documentCandidates.length,extractionMethod:'scheduled_archive_catalogue_parser'}));
      for(const candidate of documentCandidates){
        // Candidate admission checks are review signals, never deletion gates.
        extracted++;
        const byIdMatch=byId.get(String(candidate.propertyId));
        if(!byIdMatch){
          byId.set(String(candidate.propertyId),{...candidate,status:candidate.status||'needs_review'});
          added++;
          console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'property_card_candidate_preserved',runId,localityId:locality.id,propertyId:candidate.propertyId,title:String(candidate.displayName||'').slice(0,180),admissionCheckPassed:isValidCurrentTourismPropertyRecord({...candidate,extraction:{...(candidate.extraction||{}),method:'scheduled_archive_catalogue_parser'}},locality.id)}));
          continue;
        }
        const union=(left:any[]=[],right:any[]=[])=>{
          const seen=new Set(left.map(value=>JSON.stringify(value)));
          return [...left,...right.filter(value=>{const key=JSON.stringify(value);if(seen.has(key))return false;seen.add(key);return true;})];
        };
        const merged:any={...byIdMatch};
        for(const [key,value] of Object.entries(candidate)){
          if(['evidence','contacts','roles','aliases','rentalEpisodes','reviewFlags'].includes(key))continue;
          if((merged[key]===null||merged[key]===undefined||merged[key]==='')&&value!==null&&value!==undefined&&value!=='')merged[key]=value;
        }
        merged.evidence=union(byIdMatch.evidence||[],candidate.evidence||[]);
        merged.contacts=union(byIdMatch.contacts||[],candidate.contacts||[]);
        merged.roles=union(byIdMatch.roles||[],candidate.roles||[]);
        merged.aliases=union(byIdMatch.aliases||[],candidate.aliases||[]);
        merged.rentalEpisodes=union(byIdMatch.rentalEpisodes||[],candidate.rentalEpisodes||[]);
        merged.reviewFlags=union(byIdMatch.reviewFlags||[],candidate.reviewFlags||[]);
        if(JSON.stringify(merged)!==JSON.stringify(byIdMatch)){
          merged.updatedAt=now;
          byId.set(String(candidate.propertyId),merged);
          updated++;
        }
      }
    }
    const registryBefore=JSON.parse(await readExistingBlobFromTree(entries,base+'/source-registry.json')||'{"sources":[]}');
    const rowsBefore=Array.isArray(registryBefore)?registryBefore:(registryBefore.sources||[]);
    const retainedDocSourceIds=new Set(docs.map((doc:any)=>String(doc.sourceId||'')));
    const sourceIsJunk=(row:any)=>!manualReviewSourceIds.has(String(row.sourceId||''))&&(isArchiveJunkTitle(String(row.name||''))||isArchiveSearchListingUrl(row.canonicalUrl||row.url)||isIrrelevantCurrentTourismSource(String(row.sourceFamily||''),String(row.name||''),String(row.canonicalUrl||row.url||''))||isOutsideArchivePeriod(locality.id,[row.name,row.period,archiveUrlEvidence(row.canonicalUrl||row.url)].join(' '))||(!hasLocalitySignal(locality.id,[row.name,archiveUrlEvidence(row.canonicalUrl||row.url),row.period,row.discoveredFrom].join(' '))&&!retainedDocSourceIds.has(String(row.sourceId||''))));
    const removedSearchSources=rowsBefore.filter(sourceIsJunk).length;
    const expectedOwnerSources=manualDocs.filter((doc:any)=>doc.sourceFamily==='owner_supplied_public_exports').length;
    const currentOwnerFamily=(manifestBefore.sourceFamilies||[]).find((family:any)=>family.id==='owner_supplied_public_exports');
    const existingFamilyIds=new Set((manifestBefore.sourceFamilies||[]).map((family:any)=>String(family.id)));const finalProperties=preserveAllPropertyCards([...byId.values()]);
    const finalIds=new Set(finalProperties.map((row:any)=>String(row.propertyId)));
    const missingStoredIds=properties.filter((row:any)=>!finalIds.has(String(row.propertyId))).map((row:any)=>String(row.propertyId));
    if(missingStoredIds.length)throw new Error('IMMOGR_CARD_PRESERVATION_INVARIANT_VIOLATION: '+missingStoredIds.join(','));const needsManifestRefresh=manifestBefore.localityId!==locality.id||manifestBefore.localityName!==locality.name||!manifestBefore.researchPeriod||!Array.isArray(manifestBefore.sourceFamilies)||ARCHIVE_SOURCE_FAMILIES.some(([family])=>!existingFamilyIds.has(family))||Number(manifestBefore.totals?.sources??-1)!==rowsBefore.length-removedSearchSources+manualDocs.length||Number(manifestBefore.totals?.documents??-1)!==docs.length||Number(manifestBefore.totals?.propertyRecords??-1)!==finalProperties.length||Number(manifestBefore.processing?.manualDocuments??-1)!==manualDocs.length||Number(currentOwnerFamily?.sourceCount||0)!==expectedOwnerSources;
    if(added||updated||deduplicated||removedDocs.length||removedSearchSources||needsManifestRefresh||extractionStateChanged){
      const rows=rowsBefore.map((row:any)=>manualReviewSourceIds.has(String(row.sourceId||''))?{...row,status:'manual_review',manualReviewReason:'EPERIODICA_FULLTEXT_OR_OCR_REQUIRED'}:row);
      for(const row of inventory.records||[])if(manualReviewSourceIds.has(String(row.sourceId||''))){row.fullCaptureStatus='manual_review';row.manualReviewReason='EPERIODICA_FULLTEXT_OR_OCR_REQUIRED';}
      const removedIds=new Set(removedDocs.map((doc:any)=>String(doc.sourceId||'')));
      const retainedIds=new Set(docs.map((doc:any)=>String(doc.sourceId||'')));
      const nextRows=rows.filter((row:any)=>(!removedIds.has(String(row.sourceId||''))||retainedIds.has(String(row.sourceId||'')))&&!sourceIsJunk(row));
      const removedSearchSourcesAfter=rows.length-nextRows.length;
      if(removedDocs.length||!entries.some((item:any)=>item.path===base+'/documents.jsonl'))updates[base+'/documents.jsonl']=jsonl(docs);
      if(removedDocs.length||removedSearchSourcesAfter||!entries.some((item:any)=>item.path===base+'/source-registry.json'))updates[base+'/source-registry.json']=JSON.stringify({sources:nextRows},null,2)+'\n';
      const retainedPaths=new Set(docs.map((doc:any)=>String(doc.textPath||'')).filter(Boolean));
      for(const doc of removedDocs){const path=String(doc.textPath||'');if(path&&!retainedPaths.has(path))updates[path]=null;}
      updates[base+'/properties.jsonl']=jsonl(finalProperties);
      const defaults=emptyManifest(locality.id,locality.name,now);const manifest={...defaults,...manifestBefore};
      manifest.schemaVersion=1;manifest.archiveType='immogr-locality-historical-archive';manifest.localityId=locality.id;manifest.localityName=locality.name;manifest.canton='GR';manifest.researchPeriod=archivePeriodForLocality(locality.id);manifest.status='collecting';manifest.createdAt=manifestBefore.createdAt||now;
      const familyMap=new Map<string,any>(defaults.sourceFamilies.map((family:any)=>[family.id,family]));for(const family of manifestBefore.sourceFamilies||[])familyMap.set(String(family.id),{...(familyMap.get(String(family.id))||{}),...family});manifest.sourceFamilies=[...familyMap.values()];
      manifest.totals={...defaults.totals,...(manifestBefore.totals||{})};manifest.completeness={...defaults.completeness,...(manifestBefore.completeness||{}),complete:false,unresolvedFamilies:[...new Set([...defaults.completeness.unresolvedFamilies,...(manifestBefore.completeness?.unresolvedFamilies||[])])]};
      const registryForManifest=JSON.parse(String(updates[base+'/source-registry.json']||await readExistingBlobFromTree(entries,base+'/source-registry.json')||'{\"sources\":[]}'));
      const sourceRowsForManifest=Array.isArray(registryForManifest)?registryForManifest:(registryForManifest.sources||[]);
      manifest.totals={...(manifest.totals||{}),sources:sourceRowsForManifest.length+manualDocs.length,documents:docs.length,pages:docs.reduce((n:number,d:any)=>n+Number(d.pageCount||0),0),propertyRecords:finalProperties.length};
      manifest.sourceFamilies=(manifest.sourceFamilies||[]).map((family:any)=>{const sourceCount=sourceRowsForManifest.filter((row:any)=>row.sourceFamily===family.id).length+manualDocs.filter((doc:any)=>doc.sourceFamily===family.id).length;const documentCount=docs.filter((doc:any)=>doc.sourceFamily===family.id).length+manualDocs.filter((doc:any)=>doc.sourceFamily===family.id).length;return {...family,sourceCount,documentCount,...(family.id==='owner_supplied_public_exports'?{status:sourceCount?'partially_collected':'not_started'}:{})};});
      if(!manifest.sourceFamilies.some((family:any)=>family.id==='owner_supplied_public_exports'))manifest.sourceFamilies.push({id:'owner_supplied_public_exports',label:'Owner-supplied permitted public-source exports',priority:5,status:manualDocs.length?'partially_collected':'not_started',sourceCount:manualDocs.length,documentCount:manualDocs.length});
      manifest.processing={...(manifestBefore.processing||{}),lastProcessedAt:now,documentsScanned:allDocs.length,extractedCandidates:extracted,newCards:added,updatedCards:updated,deduplicatedCards:deduplicated,removedJunkDocuments:removedDocs.length,manualDocuments:manualDocs.length,reviewRequired:finalProperties.filter((item:any)=>item.status==='needs_review').length,documentExtraction:documentExtractionState};
      manifest.updatedAt=now;updates[base+'/manifest.json']=JSON.stringify(manifest,null,2)+'\n';
    }
    const manifestPath=base+'/manifest.json';
    const coverageManifest=JSON.parse(String(updates[manifestPath]||await readExistingBlobFromTree(entries,manifestPath)||'{}'));
    const yearCoverage=buildArchiveYearCoverage(allDocs,finalProperties);
    const candidateNote='Dated residential accommodation entries are extracted into needs_review candidates; hotel/group accommodation and pre-period records are not residential property cards.';
    const currentNotes=Array.isArray(coverageManifest.completeness?.notes)?coverageManifest.completeness.notes:[];
    const nextNotes=currentNotes.filter((note:any)=>!String(note).toLowerCase().includes('property extraction is disabled'));
    if(!nextNotes.includes(candidateNote))nextNotes.push(candidateNote);
    const notesChanged=JSON.stringify(currentNotes)!==JSON.stringify(nextNotes);
    const totalsChanged=Number(coverageManifest.totals?.documents||0)!==docs.length||Number(coverageManifest.totals?.propertyRecords||0)!==finalProperties.length;
    if(JSON.stringify(coverageManifest.yearCoverage||{})!==JSON.stringify(yearCoverage)||Number(coverageManifest.processing?.manualDocuments||0)!==manualDocs.length||notesChanged||totalsChanged){
      coverageManifest.yearCoverage=yearCoverage;
      coverageManifest.completeness={...(coverageManifest.completeness||{}),complete:false,notes:nextNotes};
      coverageManifest.totals={...(coverageManifest.totals||{}),documents:docs.length,propertyRecords:finalProperties.length};
      coverageManifest.processing={...(coverageManifest.processing||{}),manualDocuments:manualDocs.length,documentsScanned:allDocs.length};
      coverageManifest.updatedAt=now;updates[manifestPath]=JSON.stringify(coverageManifest,null,2)+'\n';
    }
    byLocality[locality.id]={documents:docs.length+manualDocs.length,existingCards:properties.length,candidates:extracted,newCards:added,updatedCards:updated,deduplicatedCards:deduplicated,totalCards:finalProperties.length};
    if(!requestedLocalityId){
      propertyProcessingCursorLocality=locality.id;
      inventory.propertyProcessingCursorLocality=locality.id;
    }
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'locality_processing_completed',runId,localityId:locality.id,...byLocality[locality.id],skippedUnchangedDocuments,extractionStateChanged,durationMs:Date.now()-localityStarted,memory:memory()}));
  }
  const changedPaths=Object.keys(updates);
  if(!changedPaths.length){
    const saved=requestedLocalityId?{commitSha:parentSha}:await persistArchiveChanges({parentSha,entries,inventory,updates:{},now,leadUrl:'immogr-property-processing-cursor'});
    const report={status:'idle',reason:'no_new_property_evidence',runId,commitSha:saved.commitSha,processedLocalities:localityBatch.map(item=>item.id),nextCursor:requestedLocalityId?String(inventory.propertyProcessingCursorLocality||'')||null:propertyProcessingCursorLocality,byLocality,durationMs:Date.now()-started};
    console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'processing_cycle_completed',...report,memory:memory()}));
    return report;
  }
  const saved=await persistArchiveChanges({parentSha,entries,inventory,updates,now,leadUrl:'immogr-property-processing'});
  const report={status:'completed',runId,commitSha:saved.commitSha,archiveBytes:saved.archiveBytes,changedPaths,processedLocalities:localityBatch.map(item=>item.id),nextCursor:requestedLocalityId?String(inventory.propertyProcessingCursorLocality||'')||null:propertyProcessingCursorLocality,byLocality,durationMs:Date.now()-started};
  console.info('[ImmoGRDiagnostics]',JSON.stringify({schemaVersion:1,module:'property-card-processor',event:'processing_cycle_completed',...report,memory:memory()}));
  return report;
}

const ARCHIVE_ROOT_PATH='data/immogr/archive/';
export function mergeArchiveRecords(base:any[],incoming:any[],keyFields:string[]):any[] {
  const keyOf=(record:any)=>keyFields.map(field=>String(record?.[field]||'')).find(Boolean)||'';
  const map=new Map<string,any>();
  for(const record of base||[]){const key=keyOf(record);if(key)map.set(key,{...record});}
  for(const record of incoming||[]){const key=keyOf(record);if(!key)continue;map.set(key,{...(map.get(key)||{}),...record});}
  return [...map.values()];
}
function mergeInventoryAfterConflict(latest:any,proposed:any,leadUrl:string):any {
  const records=Array.isArray(latest.records)?latest.records.map((x:any)=>({...x})):[];
  const byUrl=new Map<string,any>(records.map((x:any)=>[String(x.url||''),x] as [string,any]));
  for(const incoming of ((Array.isArray(proposed.records)?proposed.records:[]) as any[])){
    const url=String(incoming.url||'');if(!url)continue;
    const current=byUrl.get(url);
    if(!current){const added={...incoming};records.push(added);byUrl.set(url,added);continue;}
    if(url===leadUrl){
      const merged={...current,...incoming};
      if(current.rightsReview&&current.rightsReview!=='pending'&&incoming.rightsReview==='pending')merged.rightsReview=current.rightsReview;
      if(current.sourceId&&!incoming.sourceId)merged.sourceId=current.sourceId;
      byUrl.set(url,merged);const i=records.findIndex((x:any)=>String(x.url||'')===url);if(i>=0)records[i]=merged;
    }
  }
  return {...latest,...proposed,records};
}
function mergeJsonlAfterConflict(latestText:string,proposedText:string):string {
  const latest=parseJsonl(latestText||'');const proposed=parseJsonl(proposedText||'');
  return jsonl(mergeArchiveRecords(latest,proposed,['documentId','url']));
}
function mergeRegistryAfterConflict(latestText:string,proposedText:string):string {
  const latest=JSON.parse(latestText||'{"sources":[]}');const proposed=JSON.parse(proposedText||'{"sources":[]}');
  const base=Array.isArray(latest)?latest:(latest.sources||[]);const incoming=Array.isArray(proposed)?proposed:(proposed.sources||[]);
  return JSON.stringify({sources:mergeArchiveRecords(base,incoming,['sourceId','canonicalUrl','url'])},null,2)+'\n';
}
function mergeManifestAfterConflict(latestText:string,proposedText:string,docsText:string,registryText:string,now:string):string {
  const latest=JSON.parse(latestText||'{}');const proposed=JSON.parse(proposedText||'{}');
  const docs=parseJsonl(docsText||'');const registry=JSON.parse(registryText||'{"sources":[]}');const sources=Array.isArray(registry)?registry:(registry.sources||[]);
  const manifest={...latest,...proposed,totals:{...(latest.totals||{}),...(proposed.totals||{})}};
  const latestProcessing=latest.processing||{},proposedProcessing=proposed.processing||{};
  const latestProcessedAt=Date.parse(String(latestProcessing.lastProcessedAt||'')),proposedProcessedAt=Date.parse(String(proposedProcessing.lastProcessedAt||''));
  if(Number.isFinite(latestProcessedAt)||Number.isFinite(proposedProcessedAt))manifest.processing=latestProcessedAt>=proposedProcessedAt?latestProcessing:proposedProcessing;
  manifest.totals.documents=docs.length;manifest.totals.sources=sources.length;
  manifest.totals.pages=docs.reduce((n:number,d:any)=>n+Number(d.pageCount||0),0);
  manifest.totals.propertyRecords=Number(latest.totals?.propertyRecords??proposed.totals?.propertyRecords??0);
  manifest.totals.entries=Math.max(Number(latest.totals?.entries||0),Number(proposed.totals?.entries||0));
  const familyMap=new Map<string,any>();
  for(const f of [...(latest.sourceFamilies||[]),...(proposed.sourceFamilies||[])])familyMap.set(String(f.id),{...(familyMap.get(String(f.id))||{}),...f});
  manifest.sourceFamilies=[...familyMap.values()].map((f:any)=>({...f,sourceCount:sources.filter((s:any)=>s.sourceFamily===f.id).length,documentCount:docs.filter((d:any)=>d.sourceFamily===f.id).length}));
  const notes=[...(latest.completeness?.notes||[]),...(proposed.completeness?.notes||[])];
  manifest.completeness={...(latest.completeness||{}),...(proposed.completeness||{}),complete:false,notes:[...new Set(notes)]};
  manifest.updatedAt=now;return JSON.stringify(manifest,null,2)+'\n';
}
/**
 * Merge a worker's proposed locality snapshot with the latest remote cards.
 * The latest remote propertyId set is a hard lower bound: stale workers cannot
 * overwrite or delete cards created after their initial snapshot.
 */
export function mergePropertyCardsForArchiveWrite(latest:any[],proposed:any[]):any[] {
  const merged=preserveAllPropertyCards([...(latest||[]),...(proposed||[])]);
  const ids=new Set(merged.map((row:any)=>String(row.propertyId)));
  const missing=(latest||[]).filter((row:any)=>!ids.has(String(row.propertyId))).map((row:any)=>String(row.propertyId));
  if(missing.length)throw new Error('IMMOGR_CARD_PRESERVATION_INVARIANT_VIOLATION: '+missing.join(','));
  return merged;
}

async function persistArchiveChanges(input:{parentSha:string;entries:any[];inventory:any;updates:Record<string,any>;now:string;leadUrl:string}):Promise<{commitSha:string;archiveBytes:number}>{
  let parentSha=input.parentSha;let entries=input.entries;let inventory=input.inventory;let updates:Record<string,any>={...input.updates};const {now,leadUrl}=input;
  // Every archive write is merged with the latest tree snapshot, even when there is no Git ref conflict.
  // A stale worker must never overwrite cards added after its initial checkout.
  const propertyPathsAtWrite=Object.keys(updates).filter(path=>path.endsWith('/properties.jsonl'));
  for(const propertyPath of propertyPathsAtWrite){
    const latestProperties=parseJsonl(await readExistingBlobFromTree(entries,propertyPath)||'');
    const proposedProperties=parseJsonl(String(updates[propertyPath]||''));
    const mergedProperties=mergePropertyCardsForArchiveWrite(latestProperties,proposedProperties);
    const mergedIds=new Set(mergedProperties.map((row:any)=>String(row.propertyId)));
    const missingLatestIds=latestProperties.filter((row:any)=>!mergedIds.has(String(row.propertyId))).map((row:any)=>String(row.propertyId));
    if(missingLatestIds.length)throw new Error('IMMOGR_CARD_PRESERVATION_INVARIANT_VIOLATION: '+missingLatestIds.join(','));
    updates[propertyPath]=jsonl(mergedProperties);
    const propertyManifestPath=propertyPath.replace(/properties\.jsonl$/,'manifest.json');
    if(updates[propertyManifestPath]){
      const raw=String(updates[propertyManifestPath]||'');let manifest:any;
      try{manifest=JSON.parse(raw);}catch{manifest=JSON.parse(await readExistingBlobFromTree(entries,propertyManifestPath)||'{}');}
      manifest.totals={...(manifest.totals||{}),propertyRecords:mergedProperties.length};
      updates[propertyManifestPath]=JSON.stringify(manifest,null,2)+'\n';
    }
  }
  if(propertyPathsAtWrite.length)await refreshCanonicalRegistry(entries,updates);
  for(let attempt=0;attempt<4;attempt++){
    const queueSummary=await buildArchiveQueueSummary(inventory,entries,now,updates);
     const additions:Record<string,any>={...updates,[QUEUE_SUMMARY_PATH]:queueSummary,[MANUAL_DOWNLOAD_QUEUE_PATH]:buildManualDownloadQueue(inventory.records||[],now),[INVENTORY_PATH]:JSON.stringify(inventory,null,2)+'\n'};
    const baseEntries=entries.filter((x:any)=>x.type==='blob');
    let archiveBytes=baseEntries.filter((x:any)=>String(x.path||'').startsWith(ARCHIVE_ROOT_PATH)).reduce((n:number,x:any)=>n+Number(x.size||0),0);
    for(const [path,content] of Object.entries(additions)){const old:any=entries.find((x:any)=>x.path===path);archiveBytes-=Number(old?.size||0);archiveBytes+=updateByteLength(content);}
    const budgetRaw=await readExistingBlobFromTree(entries,BUDGET_PATH);const budget=JSON.parse(budgetRaw||'{}');const oldBudgetSize=Number(entries.find((x:any)=>x.path===BUDGET_PATH)?.size||0);const bytesWithoutBudget=archiveBytes-oldBudgetSize;
    budget.enforcement='automated aggregate byte cap enforced before each archive commit; Git history excluded from working-tree measurement';
    let budgetText='';for(let pass=0;pass<4;pass++){budget.measurement={measured:true,bytes:archiveBytes,measuredAt:now};budgetText=JSON.stringify(budget,null,2)+'\n';const corrected=bytesWithoutBudget+updateByteLength(budgetText);if(corrected===archiveBytes)break;archiveBytes=corrected;}
    budget.measurement={measured:true,bytes:archiveBytes,measuredAt:now};budgetText=JSON.stringify(budget,null,2)+'\n';archiveBytes=bytesWithoutBudget+updateByteLength(budgetText);budget.measurement.bytes=archiveBytes;budgetText=JSON.stringify(budget,null,2)+'\n';
    if(archiveBytes>MAX_TOTAL_BYTES)throw new Error('IMMOGR_ARCHIVE_CAP_REACHED:'+archiveBytes);
    additions[BUDGET_PATH]=budgetText;
    const treeItems:any[]=[];
    for(const [path,content] of Object.entries(additions)){if(content===null){treeItems.push({path,mode:'100644',type:'blob',sha:null});continue;}if(typeof content==='string'){treeItems.push({path,mode:'100644',type:'blob',content});continue;}const created=await apiRequest('/git/blobs','POST',{content:content.base64,encoding:'base64'});treeItems.push({path,mode:'100644',type:'blob',sha:created.sha});}
    const baseTree=await getBaseTreeSha(parentSha);
    let newTree:any;
    try{newTree=await apiRequest('/git/trees','POST',{base_tree:baseTree,tree:treeItems});}
    catch(error){
      const message=String((error as Error)?.message||error);
      if(attempt>=3||!message.includes('GITHUB_POST_422'))throw error;
      const latestRef=await apiRequest('/git/ref/heads/main');parentSha=String(latestRef.object.sha);
      const latestCommit=await apiRequest('/git/commits/'+parentSha);
      const latestTree=await apiRequest('/git/trees/'+latestCommit.tree.sha+'?recursive=1');
      if(latestTree.truncated)throw new Error('GITHUB_TREE_TRUNCATED_DURING_TREE_RETRY');
      entries=latestTree.tree||[];(entries as any).__refSha=parentSha;
      const latestInventory=JSON.parse(await readExistingBlobFromTree(entries,INVENTORY_PATH)||'{}');
      inventory=mergeInventoryAfterConflict(latestInventory,inventory,leadUrl);
      const docsPath=Object.keys(updates).find(path=>path.endsWith('/documents.jsonl'));
      const registryPath=Object.keys(updates).find(path=>path.endsWith('/source-registry.json'));
      const manifestPath=Object.keys(updates).find(path=>path.endsWith('/manifest.json'));
      if(docsPath)updates[docsPath]=jsonl(parseJsonl(mergeJsonlAfterConflict(await readExistingBlobFromTree(entries,docsPath),String(updates[docsPath]||''))).filter((doc:any)=>!isArchiveJunkDocument(doc)));
      if(registryPath){const mergedRegistry=JSON.parse(mergeRegistryAfterConflict(await readExistingBlobFromTree(entries,registryPath),String(updates[registryPath]||'')));const rows=Array.isArray(mergedRegistry)?mergedRegistry:(mergedRegistry.sources||[]);updates[registryPath]=JSON.stringify({sources:rows.filter((row:any)=>!isArchiveJunkTitle(String(row.name||'')))},null,2)+'\n';}
      if(manifestPath&&docsPath&&registryPath)updates[manifestPath]=mergeManifestAfterConflict(await readExistingBlobFromTree(entries,manifestPath),String(updates[manifestPath]||''),String(updates[docsPath]||''),String(updates[registryPath]||''),now);
      for(const propertyPath of Object.keys(updates).filter(path=>path.endsWith('/properties.jsonl'))){
        const latestProperties=parseJsonl(await readExistingBlobFromTree(entries,propertyPath)||'');
        updates[propertyPath]=jsonl(mergePropertyCardsForArchiveWrite(latestProperties,mergeArchiveRecords(latestProperties,parseJsonl(String(updates[propertyPath]||'')),['propertyId'])));
        const propertyManifestPath=propertyPath.replace(/properties\.jsonl$/,'manifest.json');
        if(updates[propertyManifestPath]){const raw=String(updates[propertyManifestPath]||'');let manifest:any;try{manifest=JSON.parse(raw);}catch{try{manifest=JSON.parse(await readExistingBlobFromTree(entries,propertyManifestPath)||'{}');}catch{manifest={};}}manifest.totals={...(manifest.totals||{}),propertyRecords:parseJsonl(String(updates[propertyPath]||'')).length};updates[propertyManifestPath]=JSON.stringify(manifest,null,2)+'\n';}
      }
      if(Object.keys(updates).some(path=>path.endsWith('/properties.jsonl')))await refreshCanonicalRegistry(entries,updates);
      continue;
    }
    const newCommit=await apiRequest('/git/commits','POST',{message:'[skip render] [skip ci] ImmoGR archive capture '+now,tree:newTree.sha,parents:[parentSha]});
    try{
      await apiRequest('/git/refs/heads/main','PATCH',{sha:newCommit.sha,force:false});
      return {commitSha:newCommit.sha,archiveBytes};
    }catch(error){
      const message=String((error as Error)?.message||error);
      if(attempt>=3||!message.includes('GITHUB_PATCH_422'))throw error;
      const latestRef=await apiRequest('/git/ref/heads/main');parentSha=String(latestRef.object.sha);
      const latestCommit=await apiRequest('/git/commits/'+parentSha);
      const latestTree=await apiRequest('/git/trees/'+latestCommit.tree.sha+'?recursive=1');
      if(latestTree.truncated)throw new Error('GITHUB_TREE_TRUNCATED_DURING_RETRY');
      entries=latestTree.tree||[];(entries as any).__refSha=parentSha;
      const latestInventory=JSON.parse(await readExistingBlobFromTree(entries,INVENTORY_PATH)||'{}');
      inventory=mergeInventoryAfterConflict(latestInventory,inventory,leadUrl);
      const docsPath=Object.keys(updates).find(path=>path.endsWith('/documents.jsonl'));
      const registryPath=Object.keys(updates).find(path=>path.endsWith('/source-registry.json'));
      const manifestPath=Object.keys(updates).find(path=>path.endsWith('/manifest.json'));
      if(docsPath){updates[docsPath]=jsonl(parseJsonl(mergeJsonlAfterConflict(await readExistingBlobFromTree(entries,docsPath),String(updates[docsPath]||''))).filter((doc:any)=>!isArchiveJunkDocument(doc)));}
      if(registryPath){const mergedRegistry=JSON.parse(mergeRegistryAfterConflict(await readExistingBlobFromTree(entries,registryPath),String(updates[registryPath]||'')));const rows=Array.isArray(mergedRegistry)?mergedRegistry:(mergedRegistry.sources||[]);updates[registryPath]=JSON.stringify({sources:rows.filter((row:any)=>!isArchiveJunkTitle(String(row.name||'')))},null,2)+'\n';}
      if(manifestPath&&docsPath&&registryPath)updates[manifestPath]=mergeManifestAfterConflict(await readExistingBlobFromTree(entries,manifestPath),String(updates[manifestPath]||''),String(updates[docsPath]||''),String(updates[registryPath]||''),now);
      const propertyPaths=Object.keys(updates).filter(path=>path.endsWith('/properties.jsonl'));
      for(const propertyPath of propertyPaths){
        const latestProperties=parseJsonl(await readExistingBlobFromTree(entries,propertyPath)||'');
        updates[propertyPath]=jsonl(preserveAllPropertyCards([...latestProperties,...mergeArchiveRecords(latestProperties,parseJsonl(String(updates[propertyPath]||'')),['propertyId'])]));
        const manifestPath=propertyPath.replace(/properties\.jsonl$/,'manifest.json');
        if(updates[manifestPath]){
          const raw=String(updates[manifestPath]||'');let manifest:any;
          try{manifest=JSON.parse(raw);}catch{try{manifest=JSON.parse(await readExistingBlobFromTree(entries,manifestPath)||'{}');}catch{manifest={};}}
          manifest.totals={...(manifest.totals||{}),propertyRecords:parseJsonl(String(updates[propertyPath]||'')).length};
          updates[manifestPath]=JSON.stringify(manifest,null,2)+'\n';
        }
      }
      if(propertyPaths.length)await refreshCanonicalRegistry(entries,updates);
    }
  }
  throw new Error('ARCHIVE_COMMIT_RETRY_EXHAUSTED');
}
async function getBaseTreeSha(parentSha:string):Promise<string>{const c=await apiRequest('/git/commits/'+parentSha);return String(c.tree.sha);}
async function refreshCanonicalRegistry(entries:any[],updates:Record<string,any>):Promise<void>{
 const staged:any[]=[];
 for(const locality of IMMOGR_LOCALITIES){
  const propertyPath='data/immogr/archive/'+locality.id+'/properties.jsonl';
  const text=Object.prototype.hasOwnProperty.call(updates,propertyPath)?String(updates[propertyPath]||''):await readExistingBlobFromTree(entries,propertyPath);
  staged.push(...parseJsonl(text).filter((row:any)=>row&&row.localityId===locality.id&&typeof row.propertyId==='string'&&Array.isArray(row.evidence)));
 }
 const registryPath='data/immogr/registry/properties.jsonl';
 const manifestPath='data/immogr/registry/manifest.json';
 const existingText=Object.prototype.hasOwnProperty.call(updates,registryPath)?String(updates[registryPath]||''):await readExistingBlobFromTree(entries,registryPath);
 const existingCanonical=parseJsonl(existingText);
 const previousManifestText=Object.prototype.hasOwnProperty.call(updates,manifestPath)?String(updates[manifestPath]||''):await readExistingBlobFromTree(entries,manifestPath);
 let previousManifest:any=null;try{previousManifest=JSON.parse(previousManifestText||'{}');}catch{}
 const removed=ownerRemovedIds(await readExistingBlobFromTree(entries,'data/immogr/registry/excluded-properties.jsonl'));
 const allRows=[...existingCanonical,...staged].filter((row:any)=>!removed.has(String(row.propertyId)));
 const uniqueRows=(rows:any[])=>[...new Map(rows.map(row=>[String(row.propertyId||row.displayName),row])).values()];
 const isRejected=(row:any)=>String(row.propertyId||'')==='legacy-3bf89cc2633e2fcd92' ||
  (row.localityId==='grusch' && /7215 Fanas/i.test([row.displayName,row.address].join(' '))) ||
  (/Ferienwohnung Caluori/i.test(String(row.displayName||'')) && !row.address);
 const aggregateRows=uniqueRows(allRows.filter(isAggregateCatalogueRecord));
 const rejectedRows=uniqueRows(allRows.filter(isRejected));
 const nonResidentialRows=uniqueRows(allRows.filter(hasNonResidentialBuildingContext));
 const buildingLevelRows=uniqueRows(allRows.filter(isBuildingLevelCandidate));
 const excludedPath='data/immogr/registry/excluded-properties.jsonl';
 const previousExcluded=await readExistingBlobFromTree(entries,excludedPath);
 const excludedMap=new Map<string,any>(parseJsonl(previousExcluded).map((row:any)=>{const normalized=normalizeReviewStrings(row);return [String(normalized.propertyId||normalized.displayName),normalized];}));
 const addExcluded=(records:any[],reason:string)=>{for(const row of records)excludedMap.set(String(row.propertyId||row.displayName),normalizeReviewStrings({...row,exclusion:{reason,excludedAt:new Date().toISOString(),preservedFromCanonicalRegistry:true}}));};
 addExcluded(aggregateRows,'Aggregate catalogue extraction combined multiple independent properties; retained for audit and excluded from runtime cards.');
 addExcluded(rejectedRows,'Addressless duplicate accommodation row or property outside the configured target locality; retained for audit and excluded from runtime cards.');
 addExcluded(nonResidentialRows,'Official building category/class identifies a hotel, collective accommodation or non-residential building rather than an independent dwelling.');
 addExcluded(buildingLevelRows,'Whole multi-unit building-level candidate; no specific dwelling unit is identified for rent.');
 // Absolute card preservation: exclusion classifications are audit annotations only; never remove a card from the runtime registry.
 const canonical=preserveAllPropertyCards(allRows);
 const existingCanonicalIds=new Set(canonical.map((row:any)=>String(row.propertyId)));
 const missingCanonicalIds=existingCanonical.filter((row:any)=>!removed.has(String(row.propertyId))&&!existingCanonicalIds.has(String(row.propertyId))).map((row:any)=>String(row.propertyId));
 if(missingCanonicalIds.length)throw new Error('IMMOGR_CARD_PRESERVATION_INVARIANT_VIOLATION: '+missingCanonicalIds.join(','));
 updates[registryPath]=jsonl(canonical);
 updates[excludedPath]=jsonl([...excludedMap.values()].map(normalizeReviewStrings));
 updates['data/immogr-properties-compact.html']=renderCanonicalPropertyCardsHtml(canonical);
 const fields=previousManifest?.canonicalPropertyFields||[...new Set(canonical.flatMap((row:any)=>Object.keys(row)))].sort();
 updates[manifestPath]=JSON.stringify({
  ...previousManifest,
  schemaVersion:1,registryType:'immogr-canonical-residential-property-registry',generatedAt:new Date().toISOString(),
  localities:IMMOGR_LOCALITIES.length,stagedPropertyRecords:staged.length,
  legacyCardsRead:previousManifest?.legacyCardsRead??0,
  legacyResidentialRecordsImported:previousManifest?.legacyResidentialRecordsImported??0,
  backupArchiveCardsRead:previousManifest?.backupArchiveCardsRead??0,
  backupResidentialCardsRecovered:previousManifest?.backupResidentialCardsRecovered??0,
  backupCardsExcludedFromResidentialRegistry:previousManifest?.backupCardsExcludedFromResidentialRegistry??0,
  backupArchivePath:'data/immogr/recovery/PROPERTY_CARDS_ARCHIVE_401.original.md',
  backupArchiveSha256:previousManifest?.backupArchiveSha256??null,
  backupArchiveUsage:'audit-only; never read during canonical registry rebuild or runtime rendering',
  canonicalResidentialUnits:canonical.length,
  excludedAggregateCatalogueRecords:aggregateRows.length,
  excludedKnownNonResidentialBuildingRecords:nonResidentialRows.length,
  excludedKnownContaminatedOrOutOfScopeRecords:rejectedRows.length,
  excludedRecordsAuditCount:excludedMap.size,
  canonicalPropertyFieldCount:fields.length,canonicalPropertyFields:fields,
  sourceOfTruth:registryPath,derivedCardOutputs:['data/immogr-properties-compact.html','ImmoGR application screen'],
  retiredCardOutputs:['data/PROPERTY_CARDS_ARCHIVE_401.md','data/immogr-properties-607.html','data/immogr/saved-cards.json'],
  deduplication:'true property-specific listing-detail URL, unique dwelling EWID, or same locality + normalized full address + exact rooms + exact dwelling area; missing room/area values never merge by address; shared agency/search pages, EGID and EGAID alone never merge dwellings',
  contactPolicy:'unique type/value per property; preserve all source provenance; remove address-associated directory, footer, parking and unrelated-business contacts unless the property relationship is evidenced'
 },null,2)+'\n';
}

async function readExistingBlobFromTree(entries:any[],path:string):Promise<string>{
  const item=entries.find((x:any)=>x.path===path);if(!item)return '';
  const sha=String(item.sha||'');
  if(sha&&blobTextCache.has(sha)){const cached=blobTextCache.get(sha)!;blobTextCache.delete(sha);blobTextCache.set(sha,cached);return cached;}
  const blob=await apiRequest('/git/blobs/'+sha);const content=decodeBlob(blob);if(sha)cacheBlobText(sha,content);return content;
}
