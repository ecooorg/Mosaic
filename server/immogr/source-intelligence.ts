import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync, inflateSync, brotliDecompressSync } from 'node:zlib';
import { execFile as execFileCallback } from 'node:child_process';
import { getDocumentProxy, extractText } from 'unpdf';

const execFile=promisify(execFileCallback), UA='ImmoGR-SourceIntelligence/1.0';
const MAX_BYTES=20*1024*1024, PROPERTY=/ferienwohnung|ferienhaus|wohnung|apartment|appartement|studio|chalet|zimmer|unterkunft|vermiet|miete|location|affitto|locaziun|holiday home|rental/i;
type Locality = { id: string; name: string; aliases?: string[] };
type FetchOptions = { signal?: AbortSignal; accept?: string; range?: string };
const clean=(v: unknown)=>String(v||'').normalize('NFC').replace(/\u0000/g,'').replace(/[\t ]+/g,' ').trim();
const hash=(b: Uint8Array)=>createHash('sha256').update(b).digest('hex');
function urlOf(v: string | URL){try{const u=new URL(String(v));return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}}
function publicIp(ip: string){if(isIP(ip)===4){const p=ip.split('.').map(Number);return !(p[0]===10||p[0]===127||p[0]===0||p[0]===169&&p[1]===254||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===192&&p[1]===168||p[0]>=224);}if(isIP(ip)===6)return !(ip==='::1'||ip.startsWith('fc')||ip.startsWith('fd')||ip.startsWith('fe80:'));return false;}
async function fetchPublic(value: string | URL, {signal,accept='*/*',range}: FetchOptions = {}){let u=urlOf(value);if(!u)throw Error('INVALID_URL');for(let n=0;n<6;n++){const ips=await lookup(u.hostname,{all:true});if(!ips.length||ips.some(x=>!publicIp(x.address)))throw Error('PRIVATE_HOST_BLOCKED');const r=await fetch(u,{redirect:'manual',signal:signal||AbortSignal.timeout(15000),headers:{'User-Agent':UA,Accept:accept,...(range?{Range:range}:{})}});if([301,302,303,307,308].includes(r.status)){const loc=r.headers.get('location');if(!loc)throw Error('BAD_REDIRECT');u=new URL(loc,u);continue;}if(!r.ok)throw Error('HTTP_'+r.status);const b=Buffer.from(await r.arrayBuffer());if(b.length>MAX_BYTES)throw Error('RESPONSE_TOO_LARGE');return{bytes:b,finalUrl:u.href};}throw Error('REDIRECT_LIMIT');}
function localityHit(v: unknown,l: Locality){const t=clean(v).toLocaleLowerCase();return [l?.name,...(l?.aliases||[])].filter(Boolean).some(x=>t.includes(clean(x).toLocaleLowerCase()));}
function links(html: string,base: string){const out:{url:string;text:string}[]=[];for(const m of String(html).matchAll(/<a\b[^>]*href\s*=\s*(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)){let u;try{u=new URL(m[2].replace(/&amp;/g,'&'),base);}catch{continue;}if(!urlOf(u.href))continue;const text=clean(m[3].replace(/<[^>]+>/g,' ')).slice(0,500);if(text||/\.pdf(?:$|\?)/i.test(u.pathname))out.push({url:u.href,text});}return [...new Map(out.map(x=>[x.url,x])).values()];}

/** Tool 1 — Wayback historical snapshots. */
export async function discoverHistoricalSnapshots({domain,locality,from=2006,to=2026,limit=100,signal}: {domain:string;locality:Locality;from?:number;to?:number;limit?:number;signal?:AbortSignal}){if(!domain||!locality?.name)throw Error('DOMAIN_AND_LOCALITY_REQUIRED');const u=new URL('https://web.archive.org/cdx/search/cdx');for(const [k,v] of Object.entries({url:'*.'+domain.replace(/^\*\./,'')+'/*',output:'json',filter:'statuscode:200',from,to,fl:'timestamp,original,mimetype,statuscode,digest',collapse:'urlkey'}))u.searchParams.set(k,String(v));u.searchParams.append('filter','mimetype:(text/html|application/pdf)');const {bytes}=await fetchPublic(u,{signal,accept:'application/json'});let rows;try{rows=JSON.parse(bytes.toString());}catch{throw Error('WAYBACK_RESPONSE_INVALID');}if(!Array.isArray(rows))throw Error('WAYBACK_RESPONSE_INVALID');return rows.slice(1).filter(x=>Array.isArray(x)&&x.length>=5&&localityHit(x[1],locality)).slice(0,Math.min(500,Math.max(1,limit))).map(x=>({family:'wayback_snapshot',capturedAt:x[0],originalUrl:x[1],mimeType:x[2],digest:x[4],archiveUrl:'https://web.archive.org/web/'+x[0]+'id_/'+x[1],localityId:locality.id,status:'metadata_lead'}));}

/** Tool 2 — Common Crawl historical index. */
export async function discoverCommonCrawlCaptures({domain,locality,limit=100,signal}: {domain:string;locality:Locality;limit?:number;signal?:AbortSignal}){if(!domain||!locality?.name)throw Error('DOMAIN_AND_LOCALITY_REQUIRED');const {bytes}=await fetchPublic('https://index.commoncrawl.org/collinfo.json',{signal,accept:'application/json'});const indexes=JSON.parse(bytes.toString());if(!Array.isArray(indexes))throw Error('COMMON_CRAWL_INDEX_INVALID');const out:any[]=[];for(const idx of indexes.slice(0,3)){if(out.length>=limit)break;const u=new URL(idx['cdx-api']);u.searchParams.set('url','*.'+domain.replace(/^\*\./,'')+'/*');u.searchParams.set('output','json');u.searchParams.set('filter','status:200');u.searchParams.append('filter','mime:(text/html|application/pdf)');u.searchParams.set('collapse','urlkey');try{const r=await fetchPublic(u,{signal,accept:'application/json'});for(const line of r.bytes.toString().split(/\r?\n/).filter(Boolean)){let x;try{x=JSON.parse(line);}catch{continue;}if(!localityHit(x.url,locality))continue;out.push({family:'common_crawl',index:idx.id,timestamp:x.timestamp,mimeType:x.mime,archiveUrl:'https://data.commoncrawl.org/'+x.filename,warcFilename:x.filename,warcOffset:Number(x.offset),warcLength:Number(x.length),originalUrl:x.url,localityId:locality.id,status:'metadata_lead'});if(out.length>=limit)break;}}catch(e){out.push({family:'common_crawl',index:idx.id,localityId:locality.id,status:'source_error',errorCode:String(e instanceof Error ? e.message : e).slice(0,80)});}}return out;}

/** Fetch one Common Crawl WARC record by its CDX byte range. The returned payload is the archived HTTP entity, not WARC framing. */
export function parseCommonCrawlWarcPayload(bytes: Uint8Array) {
  let record=Buffer.from(bytes);
  if(record.length>=2&&record[0]===0x1f&&record[1]===0x8b){try{record=gunzipSync(record,{maxOutputLength:MAX_BYTES});}catch{throw Error('WARC_GZIP_INVALID');}}
  const raw = record.toString('latin1');
  const first = raw.indexOf('\r\n\r\n');
  if (first < 0) throw Error('WARC_HEADER_INVALID');
  const second = raw.indexOf('\r\n\r\n', first + 4);
  if (second < 0) throw Error('WARC_HTTP_HEADER_INVALID');
  const httpHeaders = raw.slice(first + 4, second);
  const contentType = httpHeaders.match(/^content-type:\s*([^\r\n]+)/im)?.[1] || 'application/octet-stream';
  const contentEncoding = (httpHeaders.match(/^content-encoding:\s*([^\r\n]+)/im)?.[1] || '').trim().toLowerCase();
  let body = record.subarray(second + 4);
  if (!body.length) throw Error('WARC_PAYLOAD_EMPTY');
  try { if (contentEncoding === 'gzip' || contentEncoding === 'x-gzip') body = gunzipSync(body,{maxOutputLength:MAX_BYTES}); else if (contentEncoding === 'deflate') body = inflateSync(body,{maxOutputLength:MAX_BYTES}); else if (contentEncoding === 'br') body = brotliDecompressSync(body,{maxOutputLength:MAX_BYTES}); } catch { throw Error('WARC_HTTP_BODY_DECOMPRESSION_FAILED'); }
  if(body.length>MAX_BYTES)throw Error('WARC_PAYLOAD_TOO_LARGE');
  return { bytes: body, contentType, sha256: hash(body) };
}

export async function fetchCommonCrawlWarcRecord({ filename, offset, length, signal }: { filename: string; offset: number | string; length: number | string; signal?: AbortSignal }) {
  const file = String(filename || '').replace(/^\/+/, '');
  const start = Number(offset), size = Number(length);
  if (!/^[A-Za-z0-9._/-]+$/.test(file) || file.split('/').includes('..') || !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) throw Error('COMMON_CRAWL_RANGE_INVALID');
  const { bytes } = await fetchPublic('https://data.commoncrawl.org/' + file, { signal, range: 'bytes=' + start + '-' + (start + size - 1) });
  return parseCommonCrawlWarcPayload(bytes);
}

/** Tool 3 — registered Swiss archive catalogue templates only. */
export async function discoverSwissArchiveRecords({source,locality,signal}: {source:{id:string;family?:string;searchUrlTemplates:string[]};locality:Locality;signal?:AbortSignal}){if(!source?.id||!Array.isArray(source.searchUrlTemplates)||!locality?.name)throw Error('REGISTERED_SOURCE_REQUIRED');const out:any[]=[];for(const t of source.searchUrlTemplates.slice(0,8)){const u=urlOf(t.replaceAll('{locality}',encodeURIComponent(locality.name)));if(!u)continue;try{const r=await fetchPublic(u,{signal,accept:'text/html,application/json'});const html=r.bytes.toString();out.push({sourceId:source.id,family:source.family||'swiss_archive_catalogue',queryUrl:u.href,finalUrl:r.finalUrl,localityId:locality.id,pageTitle:clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]).slice(0,300),links:links(html,r.finalUrl).filter(x=>localityHit(x.text+' '+x.url,locality)||PROPERTY.test(x.text)).slice(0,100),status:'catalogue_page_retrieved'});}catch(e){out.push({sourceId:source.id,queryUrl:u.href,localityId:locality.id,status:'source_error',errorCode:String(e?.message||e).slice(0,80)});}}return out;}

/** Tool 4 — relevance-gated local web graph; links are leads, not crawl permission. */
export function discoverLocalWebGraph(html: string,pageUrl: string,locality: Locality,{maxLinks=100}: {maxLinks?:number} = {}){const base=urlOf(pageUrl);if(!base)return[];return links(html,base.href).filter(x=>localityHit(x.text+' '+x.url,locality)&&PROPERTY.test(x.text+' '+x.url)).slice(0,Math.min(500,Math.max(1,maxLinks))).map(x=>({...x,localityId:locality.id,family:'local_web_graph',discoveryStatus:'metadata_lead',discoveredFrom:base.href,crawlPolicy:'single_page_relevance_gate'}));}

/** Print-source OCR: embedded PDF text first, Poppler/Tesseract fallback for scanned pages. */
function parseTesseractTsv(tsv:string){
  const rows=tsv.split(/\r?\n/);const header=(rows.shift()||'').split('\t');const index=(name:string)=>header.indexOf(name);const groups=new Map<string,any>();
  for(const row of rows){const cells=row.split('\t');const text=String(cells[index('text')]||'').trim();if(!text||Number(cells[index('level')])!==5)continue;const page=Number(cells[index('page_num')]||1),block=Number(cells[index('block_num')]||0),paragraph=Number(cells[index('par_num')]||0),line=Number(cells[index('line_num')]||0);const key=[page,block,paragraph,line].join(':');const x=Number(cells[index('left')]||0),y=Number(cells[index('top')]||0),w=Number(cells[index('width')]||0),h=Number(cells[index('height')]||0),confidence=Number(cells[index('conf')]||0);const item=groups.get(key)||{page,x,y,right:x+w,bottom:y+h,confidence,text:[]};item.x=Math.min(item.x,x);item.y=Math.min(item.y,y);item.right=Math.max(item.right,x+w);item.bottom=Math.max(item.bottom,y+h);item.confidence=Math.min(item.confidence,confidence);item.text.push(text);groups.set(key,item);}
  const layout=[...groups.values()].map(item=>({page:item.page,x:item.x,y:item.y,width:item.right-item.x,height:item.bottom-item.y,confidence:Math.round(item.confidence),text:item.text.join(' ')}));
  return{text:layout.map(item=>item.text).join('\n'),layout};
}
export async function extractPrintedDocument(input: Uint8Array,{mimeType='application/pdf',language='deu+fra+ita+eng',maxPages=80}: {mimeType?:string;language?:string;maxPages?:number} = {}){
  const b=Buffer.from(input);if(!b.length||b.length>MAX_BYTES)throw Error('PRINT_DOCUMENT_SIZE_INVALID');
  const isPdf=/pdf/i.test(mimeType)||(b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70);
  const mediaType=String(mimeType).split(';')[0].trim().toLowerCase();const isPng=b.length>8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const isJpeg=b.length>3&&b[0]===255&&b[1]===216&&b[2]===255;const isTiff=b.length>4&&((b[0]===73&&b[1]===73&&b[2]===42&&b[3]===0)||(b[0]===77&&b[1]===77&&b[2]===0&&b[3]===42));const isBmp=b.length>2&&b[0]===66&&b[1]===77;const isRaster=/^image\/(?:png|jpeg|tiff|bmp)$/i.test(mediaType)||isPng||isJpeg||isTiff||isBmp;
  if(!isPdf&&!isRaster)throw Error('UNSUPPORTED_PRINT_DOCUMENT_TYPE');
  const checksum=hash(b);let pdf:any=null,text='';
  if(isPdf){pdf=await getDocumentProxy(new Uint8Array(b),{maxImageSize:16000000});if(pdf.numPages>maxPages)throw Error('PDF_PAGE_LIMIT');const raw=await extractText(pdf,{mergePages:true});text=clean(raw.text);if(text.length>=80)return{text,method:'pdf_text',checksum,pageCount:pdf.numPages,language,needsReview:false};}
  const dir=await mkdtemp(join(tmpdir(),'immogr-print-'));
  try{
    const extension=isPdf?'pdf':isPng||mediaType.includes('png')?'png':isTiff||mediaType.includes('tiff')?'tiff':isBmp||mediaType.includes('bmp')?'bmp':'jpg';
    const p=join(dir,'source.'+extension);await writeFile(p,b);
    const pages:string[]=[],ocrLayoutFallbackPages:number[]=[],ocrLayout:any[]=[];
    if(isRaster){
      const primary=await execFile('tesseract',[p,'stdout','-l',language,'--psm','3','tsv'],{timeout:60000,maxBuffer:4*1024*1024});const parsed=parseTesseractTsv(primary.stdout);let page=clean(parsed.text),layout=parsed.layout;
      if(page.length<80){try{const alternate=await execFile('tesseract',[p,'stdout','-l',language,'--psm','6','tsv'],{timeout:60000,maxBuffer:4*1024*1024});const candidate=parseTesseractTsv(alternate.stdout);if(candidate.text.length>page.length){page=clean(candidate.text);layout=candidate.layout;ocrLayoutFallbackPages.push(...[...new Set(candidate.layout.map((row:any)=>Number(row.page)||1))]);}}catch{}}
      pages.push(page);ocrLayout.push(...layout);
    }else{
      const prefix=join(dir,'page');await execFile('pdftoppm',['-f','1','-l',String(Math.min(pdf.numPages,maxPages)),'-r','250','-png',p,prefix],{timeout:120000,maxBuffer:1024*1024});
      const imgs=(await readdir(dir)).filter(x=>/^page-\d+\.png$/.test(x)).sort((a,b)=>Number(a.match(/\d+/)?.[0])-Number(b.match(/\d+/)?.[0]));
      for(const img of imgs){const pageNumber=pages.length+1;const primary=await execFile('tesseract',[join(dir,img),'stdout','-l',language,'--psm','3','tsv'],{timeout:60000,maxBuffer:4*1024*1024});const parsed=parseTesseractTsv(primary.stdout);let page=clean(parsed.text),layout=parsed.layout;if(page.length<80){try{const alternate=await execFile('tesseract',[join(dir,img),'stdout','-l',language,'--psm','6','tsv'],{timeout:60000,maxBuffer:4*1024*1024});const candidate=parseTesseractTsv(alternate.stdout);if(candidate.text.length>page.length){page=clean(candidate.text);layout=candidate.layout;ocrLayoutFallbackPages.push(pageNumber);}}catch{}}pages.push(page);ocrLayout.push(...layout.map((row:any)=>({...row,page:pageNumber})));}
    }
    const ocr=pages.join('\n\n');return{text:ocr,method:'tesseract_ocr',checksum,pageCount:isRaster?Math.max(1,...ocrLayout.map((row:any)=>Number(row.page)||1)):pdf.numPages,ocrPages:isRaster?Math.max(1,...ocrLayout.map((row:any)=>Number(row.page)||1)):pages.length,ocrLayoutFallbackPages,ocrLayout:ocrLayout.slice(0,500),language,needsReview:ocr.length<80||pages.some(page=>page.length<20)};
  }catch(e){return{text,method:isPdf?'pdf_text_insufficient':'image_ocr_failed',checksum,pageCount:isRaster?1:pdf?.numPages||0,language,needsReview:true,ocrError:String(e?.message||e).slice(0,120)};}
  finally{await rm(dir,{recursive:true,force:true});}
}

/** Six-stage runner with explicit partial-state telemetry. */
export async function runSixStageSourcePipeline(input: unknown,a: {discover:(x:unknown)=>Promise<any>;capture:(x:any)=>Promise<any>;extract:(x:any)=>Promise<any>;resolveCandidates:(x:any)=>Promise<any>;qualify:(x:any)=>Promise<any>;persist:(x:any,trace:any[])=>Promise<any>}){const trace:any[]=[];const run=async(name: string,fn: ()=>Promise<any>)=>{const startedAt=new Date().toISOString();try{const v=await fn();trace.push({stage:name,status:'complete',startedAt,finishedAt:new Date().toISOString(),count:Array.isArray(v)?v.length:v==null?0:1});return v;}catch(e){trace.push({stage:name,status:'partial',startedAt,finishedAt:new Date().toISOString(),errorCode:String(e?.message||e).slice(0,100)});return null;}};const s=await run('1_source_discovery',()=>a.discover(input)),d=await run('2_document_capture',()=>a.capture(s||[])),x=await run('3_document_intelligence',()=>a.extract(d||[])),p=await run('4_property_extraction',()=>a.resolveCandidates(x||[])),e=await run('5_evidence_and_identity_review',()=>a.qualify(p||[])),saved=await run('6_archive_persistence_and_feedback',()=>a.persist(e||[],trace));return{status:trace.every(x=>x.status==='complete')?'complete':'partial',trace,persisted:saved};}
