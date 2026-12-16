import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { IMMOGR_LOCALITIES } from './localities.ts';
import { readManualUploadDocuments } from './manual-upload-index.ts';

export type ArchiveCoverageStatus = 'not_started' | 'sources_discovered' | 'partially_collected' | 'collected' | 'unavailable' | 'manual_review';
export type ArchiveSourceFamily = { id: string; label: string; priority: number; status: ArchiveCoverageStatus; sourceCount: number; documentCount: number; note?: string };
export type LocalityArchiveManifest = {
 schemaVersion: 1; archiveType: 'immogr-locality-historical-archive'; localityId: string; localityName: string; canton: string;
 researchPeriod: { from: number; to: number }; createdAt: string; updatedAt: string;
 status: 'inventory_started' | 'collecting' | 'analysis_ready'; sourceFamilies: ArchiveSourceFamily[];
 totals: { sources: number; documents: number; pages: number; entries: number; propertyRecords: number };
 completeness: { assessedAt: string | null; complete: boolean; unresolvedFamilies: string[]; notes: string[] };
};
export type ArchiveEvidence = { sourceId: string; documentId?: string; url: string; title?: string; page?: number | null; entry?: string | null; quote?: string; publishedAt?: string | null; retrievedAt?: string | null; confidence?: 'high' | 'medium' | 'low' | 'unassessed' };
export type ArchiveProperty = {
 propertyId: string; localityId: string; displayName: string; unitType: 'apartment' | 'house' | 'chalet' | 'other' | 'unknown';
 address?: string | null; rooms?: number | null; areaSqm?: number | null; areaSqmReported?: number | null; buildingTypeLabel?: string | null; mapReference?: string | null; aliases?: string[]; description?: string;
 priceText?: string | null; askingRentCHF?: number | null; askingRentPeriod?: string | null;
 rentalEpisodes?: Array<{ from?: string | null; to?: string | null; format?: string; evidenceIds?: string[] }>;
 roles?: Array<{ name: string; role: string; confidence?: string; evidenceIds?: string[] }>;
 contacts?: Array<{ type: 'email' | 'phone' | 'website' | 'postal'; value: string; role: string; directness?: string; evidenceIds?: string[] }>;
 evidence: ArchiveEvidence[]; status?: string; updatedAt?: string;
};
export type ArchiveDocument = {
 documentId: string; localityId: string; sourceId: string; title: string; url: string; publisher?: string; sourceFamily: string;
 publishedAt?: string | null; retrievedAt: string; contentType?: string; pageCount?: number; extractedText?: string;
 textPath?: string; sha256?: string; archiveUrl?: string; accessStatus?: string; rightsStatus?: string; entryCount?: number;
};
export type ArchiveSearchCard = {
 id: string; title: string; url: string; host: string; locality: string; address: string | null; unitType: ArchiveProperty['unitType']; priceText: string | null; priceAmount: number | null;
 currency: string | null; pricePeriod: string | null; rooms: number | null; areaSqm: number | null; areaSqmReported?: number | null; buildingTypeLabel?: string | null; mapReference: string | null; bedsText: string | null; excerpt: string; description?: string | null; sourceId: string;
 status?: string;
 httpStatus: number; fetchedAt: string; evidence: ArchiveEvidence[];
 rentalEpisodes: NonNullable<ArchiveProperty['rentalEpisodes']>; roles: NonNullable<ArchiveProperty['roles']>;
 contacts: NonNullable<ArchiveProperty['contacts']>;
 supportingDocuments?: Array<{ id: string; title: string; url: string; excerpt: string; sourceFamily: string; pageCount?: number; sha256?: string }>;
};
export type ArchiveStatusResult = { localityId: string; localityName: string; manifest: LocalityArchiveManifest; sources: number; documents: number;
 propertyRecords: number; sourceFamiliesTotal: number; sourceFamiliesCovered: number; sourceFamiliesUnresolved: number; searchReady: boolean };
const SOURCE_FAMILIES: Array<Omit<ArchiveSourceFamily, 'status' | 'sourceCount' | 'documentCount'>> = [
 { id: 'historical_accommodation_catalogues', label: 'Historical accommodation catalogues and brochures', priority: 1 },
 { id: 'municipal_and_tourism_archives', label: 'Municipal and tourist-office archives', priority: 1 },
 { id: 'public_documents_and_maps', label: 'Public PDFs, municipal documents and address records', priority: 1 },
 { id: 'historical_newspapers_and_classifieds', label: 'Historical newspapers and local classifieds', priority: 2 },
 { id: 'owner_websites', label: 'Individual owner and landlord websites', priority: 2 },
 { id: 'wayback_snapshots', label: 'Internet Archive Wayback snapshots', priority: 2 },
 { id: 'common_crawl', label: 'Common Crawl archived captures', priority: 3 },
 { id: 'local_associations_and_directories', label: 'Local associations and public directories', priority: 3 },
 { id: 'current_tourism_catalogues', label: 'Current tourism accommodation catalogues', priority: 4 },
 { id: 'supporting_property_sources', label: 'Supporting property and intermediary sources', priority: 5 },
 { id: 'owner_supplied_public_exports', label: 'Owner-supplied permitted public-source exports', priority: 5 },
];
const ARCHIVE_ROOT = path.resolve(process.cwd(), 'data/immogr/archive');
const MAX_JSONL_BYTES = 32 * 1024 * 1024, MAX_RECORD_BYTES = 2 * 1024 * 1024;
function safeLocality(localityId: string) {
 const locality = IMMOGR_LOCALITIES.find(item => item.id === localityId);
 if (!locality) throw new Error('UNKNOWN_LOCALITY');
 return locality;
}
function archivePath(localityId: string, fileName: string) { return path.join(ARCHIVE_ROOT, safeLocality(localityId).id, fileName); }
function emptyManifest(localityId: string): LocalityArchiveManifest {
 const locality = safeLocality(localityId), now = new Date(0).toISOString();
 return { schemaVersion: 1, archiveType: 'immogr-locality-historical-archive', localityId, localityName: locality.name, canton: locality.canton,
  researchPeriod: { from: localityId === 'tschiertschen' ? 2006 : new Date().getFullYear() - 20, to: new Date().getFullYear() },
  createdAt: now, updatedAt: now, status: 'inventory_started',
  sourceFamilies: SOURCE_FAMILIES.map(family => ({ ...family, status: 'not_started', sourceCount: 0, documentCount: 0 })),
  totals: { sources: 0, documents: 0, pages: 0, entries: 0, propertyRecords: 0 },
  completeness: { assessedAt: null, complete: false, unresolvedFamilies: SOURCE_FAMILIES.map(family => family.id), notes: ['No locality archive inventory has been completed.'] } };
}
const REMOTE_ARCHIVE_CACHE = new Map<string,{expiresAt:number;text:string|null}>();

const REMOTE_ARCHIVE_CACHE_TTL_MS = 5_000;
export function invalidateLocalityArchiveCache(localityId:string):void {
 const id=String(localityId||'').trim().toLowerCase();
 if(!/^[a-z0-9-]+$/.test(id))return;
 const repository=process.env.IMMOGR_GITHUB_REPOSITORY||'ecooorg/Mosaic';
 const branch=process.env.IMMOGR_GITHUB_BRANCH||'main';
 const prefix=repository+'@'+branch+':data/immogr/archive/'+id+'/';
 for(const key of REMOTE_ARCHIVE_CACHE.keys())if(key.startsWith(prefix))REMOTE_ARCHIVE_CACHE.delete(key);
 REMOTE_ARCHIVE_CACHE.delete(repository+'@'+branch+':data/immogr/registry/properties.jsonl');
 REMOTE_ARCHIVE_CACHE.delete(repository+'@'+branch+':data/immogr/registry/manifest.json');
}
export async function readArchiveRepositoryText(repositoryPath:string):Promise<string|null> {
 const normalized=String(repositoryPath||'').replace(/\\/g,'/').replace(/^\/+/,'');
 if((!normalized.startsWith('data/immogr/archive/')&&!normalized.startsWith('data/immogr/registry/'))||normalized.split('/').includes('..'))return null;
 const repository=process.env.IMMOGR_GITHUB_REPOSITORY||'ecooorg/Mosaic';
 const branch=process.env.IMMOGR_GITHUB_BRANCH||'main';
 const cacheKey=repository+'@'+branch+':'+normalized;
 const cached=REMOTE_ARCHIVE_CACHE.get(cacheKey);
 if(cached&&cached.expiresAt>Date.now())return cached.text;
 const token=process.env.IMMOGR_GITHUB_TOKEN||'';
 try{
  const encodedPath=normalized.split('/').map(encodeURIComponent).join('/');
  const requestUrl=token
   ?'https://api.github.com/repos/'+repository+'/contents/'+encodedPath+'?ref='+encodeURIComponent(branch)
   :'https://raw.githubusercontent.com/'+repository+'/'+encodeURIComponent(branch)+'/'+encodedPath;
  const headers:Record<string,string>={Accept:token?'application/vnd.github.raw+json':'text/plain','User-Agent':'ImmoGR-ArchiveReader/1.0'};
  if(token){headers.Authorization='Bearer '+token;headers['X-GitHub-Api-Version']='2022-11-28';}
  const response=await fetch(requestUrl,{headers,signal:AbortSignal.timeout(12_000)});
  if(response.status===404){REMOTE_ARCHIVE_CACHE.set(cacheKey,{expiresAt:Date.now()+REMOTE_ARCHIVE_CACHE_TTL_MS,text:null});return null;}
  if(response.ok){
   const contentType=response.headers.get('content-type')||'';
   let text:string;
   if(contentType.includes('application/json')){
    const payload=await response.json() as {content?:string;encoding?:string};
    text=payload.encoding==='base64'&&typeof payload.content==='string'?Buffer.from(payload.content.replace(/\s/g,''),'base64').toString('utf8'):String(payload.content||'');
   }else text=await response.text();
   REMOTE_ARCHIVE_CACHE.set(cacheKey,{expiresAt:Date.now()+REMOTE_ARCHIVE_CACHE_TTL_MS,text});
   return text;
  }
 }catch{/* fall back to the deployed checkout if GitHub is temporarily unavailable */}
 const localRoot=path.resolve(process.cwd(),'data/immogr');
 const localPath=path.resolve(process.cwd(),normalized);
 if(!localPath.startsWith(localRoot+path.sep))return null;
 try{return await readFile(localPath,'utf8');}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}
}
function parseJsonlContent<T>(content:string):T[] {
 if(Buffer.byteLength(content,'utf8')>MAX_JSONL_BYTES)throw new Error('ARCHIVE_FILE_TOO_LARGE');
 const records:T[]=[];
 for(const line of content.split(/\r?\n/)){
  if(!line.trim()||Buffer.byteLength(line,'utf8')>MAX_RECORD_BYTES)continue;
  try{records.push(JSON.parse(line) as T);}catch{/* malformed archive line remains visible for repair */}
 }
 return records;
}
export async function readLocalityArchive(localityId: string) {
 safeLocality(localityId);
 const base='data/immogr/archive/'+safeLocality(localityId).id;
 const [manifestText,registryText,documentsText,propertiesText]=await Promise.all([
  readArchiveRepositoryText(base+'/manifest.json'),readArchiveRepositoryText(base+'/source-registry.json'),
  readArchiveRepositoryText(base+'/documents.jsonl'),readArchiveRepositoryText('data/immogr/registry/properties.jsonl')
 ]);
 const manifest=manifestText?JSON.parse(manifestText) as LocalityArchiveManifest:emptyManifest(localityId);
 const sourceRegistry=registryText?JSON.parse(registryText):{sources:[]};
 const sources=Array.isArray(sourceRegistry)?sourceRegistry:Array.isArray(sourceRegistry?.sources)?sourceRegistry.sources:[];
 const storedDocuments=parseJsonlContent<ArchiveDocument>(documentsText||'');
 const manualDocuments=await readManualUploadDocuments(localityId);
 const documents:ArchiveDocument[]=[...storedDocuments,...manualDocuments];
 let propertyRows=parseJsonlContent<ArchiveProperty>(propertiesText||'').filter(item=>item.localityId===localityId);
 const properties=propertyRows as ArchiveProperty[];
 return {
  manifest, sources: [...sources.filter(item => item && item.localityId === localityId && typeof item.sourceId === 'string'),
   ...manualDocuments.map(document => ({ sourceId: document.sourceId, localityId, sourceFamily: document.sourceFamily,
    title: document.title, url: document.url, retrievedAt: document.retrievedAt, sourceType: 'owner_supplied_pdf',
    discoveryStatus: 'text_extracted', rightsStatus: document.rightsStatus }))],
  documents: documents.filter(item => item && item.localityId === localityId && typeof item.documentId === 'string'),
  properties: properties.filter(item => item && item.localityId === localityId && typeof item.propertyId === 'string' && typeof item.displayName === 'string' && Array.isArray(item.evidence)),
 };
}
export async function readLocalityArchiveStatus(localityId: string): Promise<ArchiveStatusResult> {
 const locality = safeLocality(localityId), archive = await readLocalityArchive(localityId), families = archive.manifest.sourceFamilies || [];
 const covered = families.filter(family => ['collected', 'partially_collected', 'sources_discovered'].includes(family.status));
 const unresolved = families.filter(family => ['not_started', 'unavailable', 'manual_review'].includes(family.status));
 return { localityId, localityName: locality.name, manifest: archive.manifest, sources: archive.sources.length, documents: archive.documents.length,
  propertyRecords: archive.properties.length, sourceFamiliesTotal: families.length, sourceFamiliesCovered: covered.length,
  sourceFamiliesUnresolved: unresolved.length, searchReady: archive.properties.length > 0 };
}
function normalize(value: unknown): string {
 return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-CH').replace(/[^a-z0-9@.+-]+/g, ' ').trim();
}
async function documentText(localityId: string, document: ArchiveDocument): Promise<string> {
  if (typeof document.extractedText === 'string' && document.extractedText) return document.extractedText;
  if (!document.textPath) return '';
  const localityRoot = path.resolve(ARCHIVE_ROOT, safeLocality(localityId).id);
  const repositoryPrefix='data/immogr/archive/'+safeLocality(localityId).id+'/';
  const repositoryPath=document.textPath.startsWith('data/immogr/archive/')?document.textPath:repositoryPrefix+document.textPath.replace(/^\/+/, '');
  if(!repositoryPath.startsWith(repositoryPrefix))return '';
  const resolved=path.resolve(localityRoot,repositoryPath.slice(repositoryPrefix.length));
  if(!resolved.startsWith(localityRoot+path.sep))return '';
  try { return await readArchiveRepositoryText(repositoryPath)||''; } catch { return ''; }
}
function documentExcerpt(content: string, terms: string[]) {
  const normalized = normalize(content);
  const first = terms.map(term => normalized.indexOf(term)).filter(index => index >= 0).sort((a,b) => a-b)[0] ?? 0;
  const start = Math.max(0, first - 180);
  return content.slice(start, start + 520).replace(/\s+/g, ' ').trim();
}
/** Build the single-page register from every locality archive plus the durable legacy card register. */
export function buildAllLocalityArchiveCards(
 localityArchives:Array<{localityId:string;localityName:string;properties:ArchiveProperty[]}>
):any[] {
 const result:any[]=[];
 const canonicalByLocality = new Map<string, ArchiveProperty[]>();
 for (const item of localityArchives) canonicalByLocality.set(item.localityId, item.properties);
 for(const localityArchive of localityArchives){
  const archiveCards=(canonicalByLocality.get(localityArchive.localityId)||[]).map(property=>{
   const evidence=property.evidence.filter(item=>item&&typeof item.url==='string'&&typeof item.sourceId==='string');
   const first=evidence[0];
   return {
    id:property.propertyId,title:property.displayName,url:first?.url||'',
    host:(()=>{try{return new URL(first?.url||'').hostname;}catch{return '';}})(),
    locality:localityArchive.localityName,address:property.address||null,unitType:property.unitType||'unknown',
    priceText:property.priceText || (property.askingRentCHF != null ? String(property.askingRentCHF) + ' CHF' + (property.askingRentPeriod ? ' / ' + property.askingRentPeriod : '') : null),priceAmount:property.askingRentCHF??null,currency:property.askingRentCHF!=null?'CHF':null,pricePeriod:property.askingRentPeriod||null,rooms:property.rooms??null,
    areaSqm:property.areaSqm??null,areaSqmReported:property.areaSqmReported??null,buildingTypeLabel:property.buildingTypeLabel||null,mapReference:property.mapReference||null,
    bedsText:(property as ArchiveProperty&{bedsText?:string|null}).bedsText||null,
    excerpt:property.description||first?.quote||'',description:property.description||null,
    sourceId:first?.sourceId||'',httpStatus:0,fetchedAt:first?.retrievedAt||property.updatedAt||'',
    evidence,rentalEpisodes:property.rentalEpisodes||[],roles:property.roles||[],contacts:property.contacts||[],
    supportingDocuments:[],status:property.status||'unverified'
   };
  });
  for(const card of archiveCards)result.push({...card,id:localityArchive.localityId+':'+String(card.id),localityId:localityArchive.localityId,locality:localityArchive.localityName});
 }
 result.sort((a,b)=>String(a.locality).localeCompare(String(b.locality),'de-CH')||String(a.title).localeCompare(String(b.title),'de-CH'));
 return result;
}
export async function searchAllLocalitiesArchive():Promise<{localityId:string;localityName:string;cards:any[];summary:Record<string,number>}> {
 const localityArchives:Array<{localityId:string;localityName:string;properties:ArchiveProperty[]}>=[];
 // The canonical registry is the only property-card read path. Locality archives are ingestion staging only.
 const registryText=await readArchiveRepositoryText('data/immogr/registry/properties.jsonl');
 let canonical=parseJsonlContent<ArchiveProperty>(registryText||'').filter(item=>item&&typeof item.propertyId==='string'&&typeof item.displayName==='string'&&Array.isArray(item.evidence));
 if(registryText===null) throw new Error('CANONICAL_REGISTRY_MISSING');
 for(const locality of IMMOGR_LOCALITIES){
  localityArchives.push({localityId:locality.id,localityName:locality.name,properties:canonical.filter(item=>item.localityId===locality.id)});
 }
 const cards=buildAllLocalityArchiveCards(localityArchives);
 return {localityId:'all',localityName:'Все 45 населённых пунктов',cards,summary:{
  localitiesTotal:IMMOGR_LOCALITIES.length,
  localitiesWithCards:new Set(cards.map(card=>card.localityId)).size,
  archivePropertyRecords:localityArchives.reduce((sum,item)=>sum+item.properties.length,0),
  totalCards:cards.length
 }};
}
export async function searchLocalityArchive(localityId: string, query = '', limit = 100) {
 const locality = safeLocality(localityId), archive = await readLocalityArchive(localityId), terms = normalize(query).split(/\s+/).filter(Boolean);
 // Read and normalize each document exactly once. The previous implementation normalized
 // every full document again for every property, producing O(properties × documents × text)
 // work and causing the 30-second Render request timeout for larger localities.
 const documentIndex = await Promise.all(archive.documents.map(async document => {
  const content = await documentText(localityId, document);
  return { document, content, searchable: normalize([document.title, document.publisher, document.sourceFamily, document.url, document.archiveUrl, content].join(' ')) };
 }));
 const cards: Array<ArchiveSearchCard & { score: number }> = [];
 for (const property of archive.properties) {
  const evidence = property.evidence.filter(item => item && typeof item.url === 'string' && typeof item.sourceId === 'string');
  const haystack = normalize([property.displayName, property.address, property.description, ...(property.aliases || []),
   ...(property.rentalEpisodes || []).map(item => [item.from, item.to, item.format].join(' ')),
   ...(property.roles || []).map(item => [item.name, item.role].join(' ')),
   ...(property.contacts || []).map(item => [item.value, item.role, item.directness].join(' ')),
   ...evidence.map(item => [item.title, item.url, item.quote, item.page, item.entry].join(' '))].join(' '));
  const matched = terms.filter(term => haystack.includes(term));
  if (terms.length && !matched.length) continue;
  const first = evidence[0];
  const propertyNeedles = [property.displayName, property.address, ...(property.aliases || [])]
   .filter(Boolean).map(value => normalize(value)).filter(value => value.length >= 5);
  const supportingDocuments = documentIndex.filter(item => item.content && propertyNeedles.some(needle => item.searchable.includes(needle)))
   .slice(0, 5).map(({ document, content }) => ({ id: document.documentId, title: document.title, url: document.url,
    excerpt: documentExcerpt(content, [normalize(property.displayName)]), sourceFamily: document.sourceFamily,
    pageCount: document.pageCount, sha256: document.sha256 }));
  cards.push({ id: property.propertyId, title: property.displayName, url: first?.url || '',
   host: (() => { try { return new URL(first?.url || '').hostname; } catch { return ''; } })(),
   locality: locality.name, address: property.address || null, unitType: property.unitType || 'unknown', priceText: property.priceText || (property.askingRentCHF != null ? String(property.askingRentCHF) + ' CHF' + (property.askingRentPeriod ? ' / ' + property.askingRentPeriod : '') : null), priceAmount: property.askingRentCHF ?? null, currency: property.askingRentCHF != null ? 'CHF' : null, pricePeriod: property.askingRentPeriod || null, rooms: property.rooms ?? null, areaSqm: property.areaSqm ?? null, areaSqmReported: property.areaSqmReported ?? null, buildingTypeLabel: property.buildingTypeLabel || null, mapReference: property.mapReference || null, bedsText: (property as ArchiveProperty & { bedsText?: string | null }).bedsText || null,
   excerpt: property.description || first?.quote || '', description: property.description || null,
   sourceId: first?.sourceId || '', httpStatus: 0, fetchedAt: first?.retrievedAt || property.updatedAt || '',
   evidence, rentalEpisodes: property.rentalEpisodes || [], roles: property.roles || [], contacts: property.contacts || [],
   status: property.status || 'unverified', score: terms.length ? matched.length / terms.length : 1, supportingDocuments });
 }
 const statusRank = (status: string) => status === 'cross_checked_historical_current' ? 0 : status === 'verified' ? 1 : status === 'provisional_historical_candidate' ? 2 : status === 'needs_review' ? 3 : 4;
 cards.sort((a, b) => b.score - a.score || statusRank(a.status || '') - statusRank(b.status || '') || b.evidence.length - a.evidence.length || a.title.localeCompare(b.title, 'de-CH'));
 const documentMatches = documentIndex.map(({ document, content, searchable }) => {
  const matched = terms.filter(term => searchable.includes(term));
  if (terms.length && !matched.length) return null;
  const titleMatches = terms.filter(term => normalize(document.title).includes(term));
  return { id: document.documentId, title: document.title, url: document.url, archiveUrl: document.archiveUrl || null,
   publisher: document.publisher || null, sourceFamily: document.sourceFamily, publishedAt: document.publishedAt || null,
   retrievedAt: document.retrievedAt, excerpt: documentExcerpt(content || document.title, terms),
   score: terms.length ? matched.length / terms.length + titleMatches.length / terms.length : 1 };
 }).filter((item): item is NonNullable<typeof item> => Boolean(item));
 documentMatches.sort((a,b) => b.score - a.score || a.title.localeCompare(b.title, 'de-CH'));
 return { localityId, localityName: locality.name, query,
  summary: { archiveSources: archive.sources.length, archiveDocuments: archive.documents.length, propertyRecords: archive.properties.length,
   searchMatches: cards.length, documentMatches: documentMatches.length, sourceFamiliesTotal: archive.manifest.sourceFamilies.length,
   sourceFamiliesCovered: archive.manifest.sourceFamilies.filter(f => ['collected','partially_collected','sources_discovered'].includes(f.status)).length,
   sourceFamiliesUnresolved: archive.manifest.sourceFamilies.filter(f => ['not_started','unavailable','manual_review'].includes(f.status)).length },
  cards: cards.slice(0, Math.max(1, Math.min(200, Math.floor(limit)))),
  documentMatches: documentMatches.slice(0, Math.max(1, Math.min(200, Math.floor(limit)))),
  coverage: archive.manifest.sourceFamilies, completeness: archive.manifest.completeness,
  disclaimer: 'Results are read locally from the locality archive. Document matches are source material; only separately verified property records appear as property cards. No remote search request is made.' };
}
