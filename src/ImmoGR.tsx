import { useEffect, useRef, useState } from 'react';
import { TopBar } from './TopBar';
import { CaptureBanner, HelperSetup, NextBatch, captureAddress, isListLink, useCaptureSaved } from './immogr/ManualCapture';
import { toEnglishDeep, toEnglishNotes } from './immogr/english-notes';
import { readPlace, useKeepPlace } from './immogr/keepPlace';
import { TEXT_SIZES, useTextSize } from './immogr/textSize';
import { matchRegistry, registryIndex } from './immogr/promotion';
import { collectCandidates, isBare } from './immogr/candidates';
import { PROPERTY_CARD_DISPLAY_LIMITS, compactDisplayText, compactPropertyCharacteristics, byFoundDate,describeFilters,filterPropertyCards,foundDateText, registryStaleSince, toPropertyDisplayModel, type PropertyCardFilters, type PropertyCardInput } from './immogr/property-display-model';
type ArchiveCard = PropertyCardInput & {
  listedUrl?: string; listParsedAt?: string; foundSources?: string[]; foundAt?: string;
  supportingDocuments?: Array<{ id: string; title: string; url: string; excerpt?: string; sourceFamily?: string; pageCount?: number; sha256?: string }>;
  id: string; localityId?: string; url: string; host: string; sourceId: string; excerpt: string;
  evidence: NonNullable<PropertyCardInput['evidence']>;
  rentalEpisodes: NonNullable<PropertyCardInput['rentalEpisodes']>;
  roles: NonNullable<PropertyCardInput['roles']>;
  contacts: NonNullable<PropertyCardInput['contacts']>;
};
type DocumentMatch = { id: string; title: string; url: string; archiveUrl?: string | null; publisher?: string | null; sourceFamily: string; publishedAt?: string | null; retrievedAt: string; excerpt: string; score: number };
type ArchiveReport = { success: boolean; mode: string; localityId: string; localityName: string; summary: Record<string, number>; cards: ArchiveCard[]; documentMatches: DocumentMatch[]; coverage: unknown[]; completeness: unknown; disclaimer: string; registrySyncedAt?: string|null; days?: number; savedPagesUnavailable?: boolean; collection?: {status:string;lastCompletedAt?:string|null;lastError?:string|null;totalLeads?:number;cadence?:string;lastLocalities?:string[]}; };
const LOCALITIES = [
 ['araschgen','Araschgen'],
 ['bonaduz','Bonaduz'],
 ['cazis','Cazis'],
 ['chur','Chur'],
 ['churwalden','Churwalden'],
 ['domat-ems','Domat/Ems'],
 ['domleschg','Domleschg'],
 ['felsberg','Felsberg'],
 ['flasch','Fläsch'],
 ['flims','Flims'],
 ['grusch','Grüsch'],
 ['haldenstein','Haldenstein'],
 ['igis','Igis'],
 ['jenins','Jenins'],
 ['laax','Laax'],
 ['landquart','Landquart'],
 ['lenzerheide','Lenzerheide'],
 ['maienfeld','Maienfeld'],
 ['maladers','Maladers'],
 ['malans','Malans'],
 ['malix','Malix'],
 ['mastrils','Mastrils'],
 ['parpan','Parpan'],
 ['passugg','Passugg'],
 ['praden','Praden'],
 ['pratval','Pratval'],
 ['reichenau','Reichenau'],
 ['rhazuns','Rhäzüns'],
 ['rodels','Rodels'],
 ['rothenbrunnen','Rothenbrunnen'],
 ['says','Says'],
 ['scharans','Scharans'],
 ['sils-im-domleschg','Sils im Domleschg'],
 ['st-peter','St. Peter'],
 ['summaprada','Summaprada'],
 ['tamins','Tamins'],
 ['thusis','Thusis'],
 ['trimmis','Trimmis'],
 ['trin','Trin'],
 ['trin-digg','Trin Digg'],
 ['trin-mulin','Trin Mulin'],
 ['tschiertschen','Tschiertschen'],
 ['untervaz','Untervaz'],
 ['valbella','Valbella'],
 ['zizers','Zizers']
] as const;
const rowStyle = { margin: '5px 0', lineHeight: 1.5, fontSize: 14, overflowWrap: 'anywhere' as const } as const;
const sourceHost=(url:string)=>{try{return new URL(url).hostname.replace(/^www\./,'');}catch{return url;}};
function Missing({children}:{children:string}) { return <span className="immogr-missing">{children}</span>; }
// Something is missing and there is a page to read it from: the card asks the Owner to save that page.
function captureStateOf(stored:ArchiveCard,model:ReturnType<typeof toPropertyDisplayModel>){
 const contacts=model.contacts,sources=model.sources;
 const captureUrl=stored.listedUrl||captureAddress([model.propertyUrl,stored.url,...sources.map(source=>source.url)]);
 // A list is parsed once; the card then keeps what the list said about it.
 const listDone=Boolean(stored.listParsedAt)&&isListLink(captureUrl);
 const needsCapture=Boolean(captureUrl)&&!stored.manualCapture&&!listDone&&!['sale','not_listing','not_housing','inactive','removed'].includes(stored.listingType)
  &&(model.rooms==null||!model.price||!model.address||contacts.length===0);
 return {captureUrl,needsCapture};
}
// “Only cards that need updating” keeps the cards that show a red banner.
function onlyToUpdate(shown:ArchiveCard[],filters:PropertyCardFilters){
 return filters.needsUpdateOnly?shown.filter(card=>captureStateOf(card,toEnglishDeep(toPropertyDisplayModel(card))).needsCapture):shown;
}
function PropertyCard({card:stored}:{card:ArchiveCard}) {
 // The model is built from the stored values; only what is shown is translated.
 const model=toEnglishDeep(toPropertyDisplayModel(stored)),card=toEnglishDeep(stored);
 const contacts=model.contacts;
 const renderContact=(item:typeof contacts[number])=>{
  const value=compactDisplayText(item.value,PROPERTY_CARD_DISPLAY_LIMITS.contactValue);
  if(item.type==='email')return <a href={'mailto:'+item.value} style={{color:'#0000ee'}}>{value}</a>;
  if(item.type==='phone')return <a href={'tel:'+item.value.replace(/[^+\d]/g,'')} style={{color:'#0000ee'}}>{value}</a>;
  if(item.type==='website'&&/^https?:\/\//i.test(item.value))return <a href={item.value} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>{value}</a>;
  return <span>{value}</span>;
 };
 const localityName=LOCALITIES.find(([id])=>id===card.localityId)?.[1]||(model.locality==='Unknown locality'?'':model.locality);
 const mapUrl=model.mapUrl||('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([model.address,model.locality].filter(Boolean).join(', ')||model.title));
 const sources=model.sources;
 const {captureUrl,needsCapture}=captureStateOf(stored,model);
 const backupFields=['backupCharacteristics','backupOtherParties','backupRentalHistory','buildingContext','contactPostalAddress','originalUnitType','priceTextRaw','registryStatus','reviewStatusRaw','updatedAt','recoverySources','officialGwr','fieldEvidence','extraction'].filter(key=>{const value=(card as any)[key];return value!=null&&value!==''&&!(Array.isArray(value)&&value.length===0)&&!(typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===0)});
 return <article className="immogr-card" data-card={stored.id} data-testid="immogr-property-card" style={{border:'1px solid #d9e0e7',borderRadius:10,background:'#fff',color:'#000',padding:'12px 14px',minWidth:0,width:'100%',maxWidth:760,boxShadow:'0 1px 3px rgba(0,0,0,.04)',overflowWrap:'anywhere'}}>
  {stored.manualCapture&&<p data-testid="immogr-captured" style={{...rowStyle,color:stored.listingType==='inactive'?'#c5221f':'#188038',fontWeight:700}}>
   {stored.listingType==='inactive'?'The listing no longer exists — checked '+String(stored.manualCapture.capturedAt).slice(0,10)
    :stored.listingType==='sale'?'For sale, not for rent — checked '+String(stored.manualCapture.capturedAt).slice(0,10)
    :captureUrl?<a data-immogr-card={stored.id} href={captureUrl} target="_blank" rel="noopener noreferrer" title="Open the listing and save it again" style={{color:'inherit'}}>Loaded from the listing page on {String(stored.manualCapture.capturedAt).slice(0,10)}</a>
    :'Loaded from the listing page on '+String(stored.manualCapture.capturedAt).slice(0,10)}
  </p>}
  {needsCapture&&<CaptureBanner key={captureUrl} cardId={stored.id} url={captureUrl}/>}
  {stored.foundSources?.length?<p data-testid="immogr-found-sources" style={{...rowStyle,color:'#8a5a00',fontWeight:700}}>Found on other sources on {String(stored.foundAt).slice(0,10)}, to be confirmed: {stored.foundSources.map((url,index)=><span key={url}>{index?', ':''}<a href={url} target="_blank" rel="noopener noreferrer">{sourceHost(url)}</a></span>)}</p>:null}
  {stored.listParsedAt&&<p data-testid="immogr-list-parsed" style={{...rowStyle,color:'#188038',fontWeight:700}}>List parsed on {String(stored.listParsedAt).slice(0,10)}{stored.listedUrl?'':' — this object is not named in it'}</p>}
  {stored.possible&&<p data-testid="immogr-registry-duplicate" style={{...rowStyle,color:'#8a5a00',fontWeight:700}}>Possible duplicate of a registry card (same address and rooms) — the Owner decides</p>}
  {!stored.manualCapture&&stored.listingType==='inactive'&&<p style={{...rowStyle,color:'#c5221f',fontWeight:700}}>The listing no longer exists</p>}
  {!!stored.possibleDuplicates?.length&&<p data-testid="immogr-possible-duplicate" style={{...rowStyle,color:'#8a5a00',fontWeight:700}}>Possible duplicate (same address and rent): {stored.possibleDuplicates.map((item:{url:string;title:string})=><a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}> {new URL(item.url).hostname.replace(/^www\./,'')}</a>)}</p>}
  {(stored.records?.length||0)>1&&<p data-testid="immogr-same-listing" style={rowStyle}><strong>Same listing, {stored.records.length} links:</strong> {stored.records.map((item:{id:string;url:string})=><a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}> {new URL(item.url).hostname.replace(/^www\./,'')}</a>)}</p>}
  <p data-testid="immogr-locality" style={rowStyle}><strong>Locality:</strong> {localityName||<Missing>Not specified</Missing>}</p>
  <p style={rowStyle}><strong>Address:</strong> {model.address||<Missing>Not specified</Missing>}</p>
  <p style={rowStyle}><strong>Type and characteristics:</strong> {compactPropertyCharacteristics(model)||<Missing>Not specified</Missing>}</p>
  {model.provisionalCharacteristics.length>0&&<div data-testid="immogr-provisional-characteristics" style={{margin:'7px 0',padding:'8px 10px',borderLeft:'3px solid #c58b25',background:'#fff8e6',borderRadius:4}}><strong>Provisional characteristics — confirmation required:</strong><ul style={{margin:'4px 0',paddingLeft:20}}>{model.provisionalCharacteristics.map((item,index)=><li key={item.label+index} style={{margin:'4px 0'}}><strong>{item.label}:</strong> {item.value} · confidence: {item.confidence}{item.sourceUrl?<span> · <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>Source</a></span>:null}{item.note?<div style={{fontSize:13,color:'#4d5660'}}>{compactDisplayText(item.note,180)}</div>:null}</li>)}</ul></div>}
  <p style={rowStyle}><strong>Property page:</strong> {stored.listedUrl?<a href={stored.listedUrl} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>Open property page</a>:model.propertyUrl?<a href={model.propertyUrl} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>{model.propertyUrlTitle||'Open property page'}</a>:<Missing>Direct link not found</Missing>}</p>
  <p style={rowStyle}><strong>Number of rooms:</strong> {model.rooms==null?<Missing>Not specified</Missing>:<>{model.rooms}{model.roomsRequiresConfirmation?' (provisional)':''}</>}</p>
  <p style={rowStyle}><strong>Price:</strong> {model.price||<Missing>Not specified</Missing>}</p>
  {foundDateText(stored)&&<p style={rowStyle}><strong>Found by agent:</strong> {foundDateText(stored)}</p>}
  <p style={rowStyle}><strong>Google Maps:</strong> <a href={mapUrl} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>Open map</a></p>
  <div style={rowStyle}><strong>Contact information:</strong> {contacts.length?<div style={{marginTop:4}}>{contacts.map(item=><div key={item.type+item.value+(item.name||'')} style={{margin:'5px 0',paddingLeft:8,borderLeft:'2px solid #e4e8ec'}}><div>{item.type==='party'?<strong>{item.name||item.value}</strong>:<>{item.name&&<strong>{item.name}: </strong>}{renderContact(item)}</>}{item.role!=='unspecified'?' — '+item.role:''}{item.confidence?' · Association confidence: '+item.confidence:''}{item.reviewStatus==='requires_confirmation'?' · confirmation required':''}</div>{item.note&&<div style={{fontSize:13,color:'#4d5660',marginTop:2}}>{compactDisplayText(item.note,420)}</div>}{item.sourceUrl&&<div style={{fontSize:13,marginTop:2}}><a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>{item.sourceTitle||'Source'}</a></div>}</div>)}</div>:<Missing>Not specified</Missing>}</div>
  <p style={{...rowStyle,marginBottom:8}}><strong>Description:</strong> {model.description||<Missing>Description not provided</Missing>}</p>
  <details data-testid="immogr-additional-details" style={{marginTop:8,borderTop:'1px solid #e4e8ec',paddingTop:7}}>
   <summary>Additional details</summary>
   <div style={{paddingTop:8}}>
    {model.ownerOrLandlord.length>0&&<p style={rowStyle}><strong>Owner / landlord:</strong> {model.ownerOrLandlord.join('; ')}</p>}
    {model.ownerPostalAddresses.length>0&&<p style={rowStyle}><strong>Owner postal address:</strong> {model.ownerPostalAddresses.map(item=>item.name+': '+item.address).join('; ')}</p>}
    {model.otherParties.length>0&&<p style={rowStyle}><strong>Other people and organisations:</strong> {model.otherParties.map(item=>[item.name,item.role,item.postalAddress].filter(Boolean).join(' — ')).join('; ')}</p>}
    {model.rentalHistory.length>0&&<p style={rowStyle}><strong>Rental history:</strong> {model.rentalHistory.join('; ')}</p>}
    <p style={rowStyle}><strong>Status:</strong> {model.marketingStatus}</p>
    <p style={rowStyle}><strong>Review:</strong> {model.reviewStatus}</p>
    <p style={rowStyle}><strong>Last checked:</strong> {model.lastChecked||<Missing>Not specified</Missing>}</p>
    {sources.length>0&&<div style={rowStyle}><strong>Sources:</strong><ul style={{margin:'4px 0',paddingLeft:20}}>{sources.map(source=><li key={source.url} style={{margin:'4px 0'}}><a href={source.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}} >{source.title}</a></li>)}</ul></div>}
    {card.supportingDocuments?.length ? <details data-testid="immogr-manual-supporting-documents"><summary>Documents ({card.supportingDocuments.length})</summary>{card.supportingDocuments.map(doc=><p key={doc.id} style={rowStyle}><a href={doc.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>{compactDisplayText(doc.title,PROPERTY_CARD_DISPLAY_LIMITS.sourceTitle)}</a></p>)}</details> : null}
    {!!card.aliases?.length&&<p style={rowStyle}><strong>Other property names:</strong> {card.aliases.join('; ')}</p>}
    {card.contacts.length>0&&<div style={rowStyle}><strong>Contact roles and provenance:</strong> {card.contacts.map((item,index)=><p key={item.type+item.value+index}>{[item.type,item.value,item.role,item.directness].filter(Boolean).join(' — ')} {[...(item.sources||[]),...(item.source?[item.source]:[])].map((source,sourceIndex)=>source.url?<a key={source.url+sourceIndex} href={source.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}> · {source.title||'Source'}</a>:null)}</p>)}</div>}
    {!!card.reviewFlags?.length&&<p style={rowStyle}><strong>Review flags:</strong> {card.reviewFlags.join('; ')}</p>}
    {card.evidence.length>0&&<div style={rowStyle}><strong>Evidence excerpts:</strong> {card.evidence.map((item,index)=><p key={item.url+String(item.page)+index}>{item.url?<a href={item.url} target="_blank" rel="noopener noreferrer" style={{color:'#0000ee'}}>{item.title||item.entry||'Source'}</a>:item.title||'Source'}{item.page!=null?' · p. '+item.page:''}{item.quote?<span> — {item.quote}</span>:null}</p>)}</div>}
    {card.discoveryRecord&&<details data-testid="immogr-candidate-source-data" style={{marginTop:8,borderTop:'1px solid #e4e8ec',paddingTop:7}}><summary>All discovered source and extraction data</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:720,overflow:'auto',padding:10,background:'#f7f9fb',borderRadius:7,fontSize:13}}>{JSON.stringify(card.discoveryRecord,null,2)}</pre></details>}
    {backupFields.map(key=><p key={key} style={rowStyle}><strong>{key}:</strong> {JSON.stringify((card as any)[key])}</p>)}
   </div>
  </details>
 </article>;
}
// Candidates list rentals and records whose kind is unknown. The other kinds are not what is searched for: they stay
// stored, so that the search does not bring them back, and are not shown (D-IMMOGR-067).
const HIDDEN_KINDS:readonly string[]=['sale','not_listing','not_housing','inactive','removed'];
const SORTED_LOCALITIES=[...LOCALITIES].sort((a,b)=>a[1].localeCompare(b[1],'de-CH'));
const isGuest=()=>{try{return sessionStorage.getItem('mosaic-guest-mode')==='1';}catch{return false;}};
// The helper notice and “Next 20” are the Owner's tools (D-IMMOGR-082). This screen needs no sign-in, so the Owner is
// known by a session in this tab, by an earlier sign-in on this device, or by the installed helper.
function useOwnerScreen(){
 const known=()=>{try{return !isGuest()&&(Boolean(sessionStorage.getItem('mosaic_cloudflare_session_v1'))||localStorage.getItem('mosaic-owner-device')==='1');}catch{return false;}};
 const [owner,setOwner]=useState(known);
 useEffect(()=>{
  if(isGuest())return;
  const timer=setTimeout(()=>{if(document.documentElement.dataset.immogrHelper)setOwner(true);},800);
  return()=>clearTimeout(timer);
 },[]);
 return owner;
}
function immogrReadHeaders(headers:Record<string,string>={}):Record<string,string>{return {...headers,...(isGuest()?{'X-Mosaic-Guest':'1'}:{})};}
const REGISTRY_SNAPSHOT_KEY='immogr.canonical-registry-snapshot.v1';
// The server sometimes refuses a request for lack of processor time; the same request passes a moment later.
async function withRetry(send:()=>Promise<Response>,waits=[1500,4000]):Promise<Response>{
 try{const response=await send();if(response.status!==503||!waits.length)return response;}
 catch(error){if(!waits.length)throw error;}
 await new Promise(done=>setTimeout(done,waits[0]));
 return withRetry(send,waits.slice(1));
}
type FilterDraft={minRooms:string;maxRooms:string;minPrice:string;maxPrice:string;minArea:string;maxArea:string;addedWithinDays?:string;needsUpdateOnly:boolean};
const EMPTY_DRAFT:FilterDraft={minRooms:'',maxRooms:'',minPrice:'',maxPrice:'',minArea:'',maxArea:'',needsUpdateOnly:false};
// The registry opens with what was found in the last week: loading everything costs many times more of the Worker.
const DEFAULT_PERIOD_DAYS=1;
const PERIOD_BUTTONS:Array<[string,number|null]>=[['All',null],['Month',31],['Week',7],['24 hours',1]];
// days 0 loads the whole registry.
async function loadCanonicalArchive(days=0): Promise<ArchiveReport> {
 let offset=0;const cards:ArchiveCard[]=[];let totalBytes=0;let first:ArchiveReport|null=null;
 for(let page=0;page<128;page++){
  const response=await withRetry(()=>fetch('/api/immogr/search-all?offset='+offset+(days?'&days='+days:''),{method:'POST',credentials:'same-origin',headers:immogrReadHeaders({'Content-Type':'application/json'}),body:JSON.stringify({})}));
  const body=await response.json().catch(()=>({}));
  if(!response.ok||!body.success||body.localityId!=='all'||!Array.isArray(body.cards))throw new Error(body.error||('Registry load failed ('+response.status+')'));
  if(!first)first=body as ArchiveReport;
  const names=new Map<string,string>(LOCALITIES.map(([id,name])=>[id,name]));
  cards.push(...body.cards.map((card:ArchiveCard)=>({...card,locality:names.get(card.localityId||'')||card.locality||card.localityId||''})));
  totalBytes=Number(body.page?.totalBytes||totalBytes);
  const next=body.page?.nextOffset;
  if(next==null)return {...first,days,cards,summary:{...first.summary,total:cards.length},completeness:{...(first.completeness as any),totalBytes,loadedCards:cards.length}};
  if(!Number.isSafeInteger(next)||next<=offset)throw new Error('Invalid ImmoGR registry page cursor.');
  offset=next;
 }
 throw new Error('ImmoGR registry exceeded the maximum number of pages.');
}
function loadCandidates(): Promise<ArchiveCard[]> {
 return collectCandidates(async offset=>{
  const response=await withRetry(()=>fetch('/api/immogr/candidates?view=rows&offset='+offset,{method:'GET',credentials:'same-origin',headers:immogrReadHeaders({'Accept':'application/json'})}));
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.error||('Candidate catalog failed ('+response.status+')'));
  return payload;
 });
}
export default function ImmoGR() {
 const [place]=useState(readPlace);
 const textSize=useTextSize();
 const [selectedLocalities,setSelectedLocalities]=useState<string[]>(()=>place.localities||LOCALITIES.map(([id])=>id)),[localityPickerOpen,setLocalityPickerOpen]=useState(false),[busy,setBusy]=useState(false),[loadingSaved,setLoadingSaved]=useState(false);
 const [filtersOpen,setFiltersOpen]=useState(false);
 // No period chosen (undefined) is the default: a week in the registry, everything in Candidates.
 const [filterDraft,setFilterDraft]=useState<FilterDraft>(()=>({...EMPTY_DRAFT,...place.draft,addedWithinDays:place.filters&&'addedWithinDays' in place.filters?place.draft?.addedWithinDays:undefined}));
 const [chosenFilters,setActiveFilters]=useState<PropertyCardFilters>((place.filters||{}) as PropertyCardFilters);
 const [report,setReport]=useState<ArchiveReport|null>(null),[error,setError]=useState('');
 const owner=useOwnerScreen();
 const [processingReport,setProcessingReport]=useState<Record<string,any>|null>(null),[externalCandidates,setExternalCandidates]=useState<ArchiveCard[]>([]),[candidateCatalog,setCandidateCatalog]=useState<ArchiveCard[]|null>(null),[candidateCatalogLoading,setCandidateCatalogLoading]=useState(false),[catalogView,setCatalogView]=useState<'registry'|'candidates'>(place.view||'registry');
 const requestSequence=useRef(0);
 const [batchStatus,setBatchStatus]=useState('');
 useEffect(()=>setBatchStatus(''),[catalogView]);
 const [staleSince,setStaleSince]=useState<string|null>(null);
 const registryDays=chosenFilters.addedWithinDays===undefined?DEFAULT_PERIOD_DAYS:chosenFilters.addedWithinDays||0;
 // Candidates are compared with every registry card, so that view needs the whole registry.
 const wantedDays=catalogView==='candidates'?0:registryDays;
 const activeFilters:PropertyCardFilters=catalogView==='registry'?{...chosenFilters,addedWithinDays:registryDays||null}:chosenFilters;
 // Every way of leaving the dialog except Reset applies what was typed: Apply, the keyboard's Enter and ×.
 const applyDraft=()=>{const numberOrNull=(value:string)=>value.trim()===''?null:Number(value);setActiveFilters({minRooms:numberOrNull(filterDraft.minRooms),maxRooms:numberOrNull(filterDraft.maxRooms),minPrice:numberOrNull(filterDraft.minPrice),maxPrice:numberOrNull(filterDraft.maxPrice),minArea:numberOrNull(filterDraft.minArea),maxArea:numberOrNull(filterDraft.maxArea),addedWithinDays:filterDraft.addedWithinDays===undefined?undefined:numberOrNull(filterDraft.addedWithinDays),needsUpdateOnly:filterDraft.needsUpdateOnly||null});setFiltersOpen(false);};
 const choosePeriod=(days:number|null)=>{setActiveFilters(value=>({...value,addedWithinDays:days}));setFilterDraft(value=>({...value,addedWithinDays:days==null?'':String(days)}));};
 const filterNotes=describeFilters(activeFilters);
 const covers=(body:ArchiveReport|null)=>Boolean(body)&&(!body!.days||(wantedDays>0&&body!.days>=wantedDays));
 useEffect(()=>{
  if(covers(report))return;
  let active=true;const sequence=++requestSequence.current;
  let cached:ArchiveReport|null=null;
  try{
   const raw=sessionStorage.getItem(REGISTRY_SNAPSHOT_KEY);
   if(raw){const parsed=JSON.parse(raw) as ArchiveReport;if(parsed?.success&&parsed.localityId==='all'&&Array.isArray(parsed.cards))cached=parsed;}
  }catch{/* An invalid or unavailable browser snapshot is ignored safely. */}
  if(cached)setReport(cached);
  setError('');setProcessingReport(null);setBusy(false);setLoadingSaved(!covers(cached));
  void loadCanonicalArchive(wantedDays)
   .then(body=>{if(active&&sequence===requestSequence.current){setReport(body);setStaleSince(registryStaleSince(body.registrySyncedAt));try{sessionStorage.setItem(REGISTRY_SNAPSHOT_KEY,JSON.stringify(body));}catch{/* Snapshot caching is best-effort; in-memory view remains valid. */}}})
   .catch(reason=>{if(active&&sequence===requestSequence.current&&!covers(cached))setError(reason instanceof Error?reason.message:'Could not load saved cards');})
   .finally(()=>{if(active&&sequence===requestSequence.current)setLoadingSaved(false);});
  return ()=>{active=false;};
 },[wantedDays]);
 function saveCurrentViewAsHtml() {
  const source=document.querySelector<HTMLElement>('[data-testid="immogr-root"]');
  if(!source)return;
  const clone=source.cloneNode(true) as HTMLElement;
  const sourceNodes=[source,...Array.from(source.querySelectorAll<HTMLElement>('*'))];
  const cloneNodes=[clone,...Array.from(clone.querySelectorAll<HTMLElement>('*'))];
  sourceNodes.forEach((node,index)=>{
   const copy=cloneNodes[index];if(!copy)return;
   const computed=window.getComputedStyle(node);
   for(let property=0;property<computed.length;property++){const name=computed.item(property);copy.style.setProperty(name,computed.getPropertyValue(name),computed.getPropertyPriority(name));}
   if(node instanceof HTMLInputElement&&copy instanceof HTMLInputElement)copy.value=node.value;
   if(node instanceof HTMLTextAreaElement&&copy instanceof HTMLTextAreaElement)copy.value=node.value;
   if(node instanceof HTMLSelectElement&&copy instanceof HTMLSelectElement)copy.value=node.value;
   if(node instanceof HTMLDetailsElement&&copy instanceof HTMLDetailsElement)copy.open=node.open;
  });
  clone.querySelector<HTMLElement>('[data-testid="immogr-search"]')?.style.setProperty('top','0px'); // no top bar in the saved file
  clone.querySelectorAll('[data-testid="immogr-save-html"]').forEach(button=>button.remove());
  clone.querySelectorAll('[data-testid="immogr-helper-setup"],[data-testid="immogr-capture"] button,[data-testid="immogr-capture"] textarea').forEach(node=>node.remove()); // they work only in the app
  const styles:string[]=[];
  for(const sheet of Array.from(document.styleSheets)){try{styles.push(Array.from(sheet.cssRules).map(rule=>rule.cssText).join('\n'));}catch{/* Computed styles are embedded inline below. */}}
  if(catalogView==='candidates'){
   const candidateOnly=clone.querySelector<HTMLElement>('[data-testid="immogr-candidate-catalog"]');
   const embeddedStyle=clone.querySelector('style');
   clone.replaceChildren(...[embeddedStyle,candidateOnly].filter((node):node is HTMLElement=>node instanceof HTMLElement));
  }
  const pageTitle=catalogView==='candidates'?'ImmoGR — Candidates':'ImmoGR — Saved view';
  const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+pageTitle+'</title><style>'+styles.join('\n')+'\n</style></head><body style="margin:0">'+clone.outerHTML+'</body></html>';
  const blob=new Blob([html],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;
  link.download=(catalogView==='candidates'?'immogr-candidates-':'immogr-view-')+new Date().toISOString().replace(/[:.]/g,'-')+'.html';
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function openCandidateCatalog() {
  setCatalogView('candidates');setError('');setProcessingReport(null);setExternalCandidates([]);
  if(candidateCatalogLoading)return;
  setCandidateCatalogLoading(true);
  try{
   setCandidateCatalog(await loadCandidates());
  }catch(reason){setError(reason instanceof Error?reason.message:'Could not load the candidate catalog.');}
  finally{setCandidateCatalogLoading(false);}
 }
 async function runLocalSearch() {
  const localityId=selectedLocalities.length===1?selectedLocalities[0]:null;if(!localityId||busy)return;const sequence=++requestSequence.current;
  setCatalogView('registry');  setBusy(true);setLoadingSaved(false);setError('');setProcessingReport(null);setExternalCandidates([]);
  try {
   // Local mode reads only the canonical private-data registry; it never calls web search or writes data.
   const next=await loadCanonicalArchive(registryDays);
   if(sequence===requestSequence.current){setReport(next);try{sessionStorage.setItem(REGISTRY_SNAPSHOT_KEY,JSON.stringify(next));}catch{/* Snapshot caching is best-effort. */}setProcessingReport({mode:'local',status:'completed',cardsFound:next.cards.filter(card=>card.localityId===localityId).length});}
  } catch(e) { if(sequence===requestSequence.current)setError(e instanceof Error?e.message:'Could not search the local archive'); }
  finally { if(sequence===requestSequence.current)setBusy(false); }
 }
 async function runExternalSearch() {
  const localityId=selectedLocalities.length===1?selectedLocalities[0]:null;if(!localityId||busy)return;const sequence=++requestSequence.current;
  setBusy(true);setLoadingSaved(false);setError('');setProcessingReport(null);setExternalCandidates([]);
  try {
   let processing:any=null;
   for(let attempt=0;attempt<19;attempt++){
    const response=await fetch('/api/immogr/external-search',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({localityId})});
    const envelope=await response.json().catch(()=>({}));processing=envelope?.data||envelope;
    if(response.status===409&&(processing.retryable||processing.status==='already_running')&&attempt<18){if(sequence===requestSequence.current)setProcessingReport({mode:'external',status:'waiting',byLocality:{},attempt:attempt+1});await new Promise(resolve=>setTimeout(resolve,10_000));continue;}
    if(!response.ok||!envelope.success||!processing)throw new Error(envelope.error||('External search failed ('+response.status+')'));
    break;
   }
   if(!processing||processing.status==='waiting'||processing.status==='already_running')throw new Error('External discovery is still running. Please retry in a moment.');
   if(sequence===requestSequence.current){setProcessingReport({...processing,mode:'external'});setExternalCandidates(Array.isArray(processing.candidates)?processing.candidates:[]);}
  } catch(e) { if(sequence===requestSequence.current)setError(e instanceof Error?e.message:'Could not complete external search'); }
  finally { if(sequence===requestSequence.current)setBusy(false); }
 }
 const allCards=report?.localityId==='all'?report.cards||[]:[];
 const selectedLocalityId=selectedLocalities.length===1?selectedLocalities[0]:null;
 // A flat for sale is not a letting: the card stays in the data, the registry does not list it.
 const cards=allCards.filter(card=>selectedLocalities.includes(card.localityId||String(card.id||'').split(':')[0])&&card.listingType!=='sale');
 const filteredCards=onlyToUpdate(filterPropertyCards(cards,activeFilters),activeFilters);
 const allFilteredCards=onlyToUpdate(filterPropertyCards(allCards,activeFilters),activeFilters);
 const wholeRegistry=Boolean(report)&&!report!.days;
 const localityCounts=new Map<string,number>(SORTED_LOCALITIES.map(([id])=>[id,0]));
 for(const card of allFilteredCards){const id=card.localityId||String(card.id||'').split(':')[0];if(localityCounts.has(id))localityCounts.set(id,(localityCounts.get(id)||0)+1);}
 const sections=SORTED_LOCALITIES.filter(([id])=>selectedLocalities.includes(id)).map(([id,name])=>({
  id,name,cards:filteredCards.filter(card=>(card.localityId||String(card.id||'').split(':')[0])===id).sort(byFoundDate)
 })).filter(section=>section.cards.length>0);
 const filtersActive=Object.values(activeFilters).some(value=>value!=null);
 useEffect(()=>{if(place.view==='candidates')void openCandidateCatalog();},[]);
 // A candidate that is now a registry card is no longer listed here.
 const inRegistry=registryIndex(allCards);
 const openCandidates=((wholeRegistry&&candidateCatalog)||[]).filter(card=>!HIDDEN_KINDS.includes(card.listingType)).map(card=>({id:card.id,...matchRegistry(card,inRegistry)})).filter(card=>!card.same);
 const openById=new Map(openCandidates.map(card=>[card.id,card]));
 const matchedCandidates=onlyToUpdate(filterPropertyCards(candidateCatalog||[],activeFilters),activeFilters).filter(card=>openById.has(card.id)).map(card=>({...card,possible:openById.get(card.id)?.possible}) as ArchiveCard);
 // A page saved in another tab: read the open view again quietly, keeping the place on screen. The last answer wins.
 const refreshSequence=useRef(0);
 useCaptureSaved(()=>{
  const sequence=++refreshSequence.current;
  if(catalogView==='candidates')void loadCandidates().then(cards=>{if(sequence===refreshSequence.current)setCandidateCatalog(cards);}).catch(()=>{});
  void loadCanonicalArchive(wantedDays).then(body=>{if(sequence!==refreshSequence.current)return;setReport(body);try{sessionStorage.setItem(REGISTRY_SNAPSHOT_KEY,JSON.stringify(body));}catch{/* Snapshot caching is best-effort. */}}).catch(()=>{});
 });
 // A find that says next to nothing is not shown as a card, only as a page to open (D-IMMOGR-080).
 const bareCandidates=matchedCandidates.filter(card=>isBare(card)&&captureStateOf(card,toEnglishDeep(toPropertyDisplayModel(card))).needsCapture);
 const bareIds=new Set(bareCandidates.map(card=>card.id));
 const filteredCandidates=matchedCandidates.filter(card=>!bareIds.has(card.id));
 const candidateGroups=filteredCandidates.reduce((groups,card)=>{
  const id=card.localityId||'unknown';
  let group=groups.find(item=>item.id===id);
  if(!group){group={id,name:LOCALITIES.find(item=>item[0]===id)?.[1]||card.locality||id,cards:[]};groups.push(group);}
  group.cards.push(card);group.cards.sort(byFoundDate);return groups;
 },[] as Array<{id:string;name:string;cards:ArchiveCard[]}>).sort((a,b)=>a.name.localeCompare(b.name,'de-CH'));
 const candidateCounts=new Map(candidateGroups.map(group=>[group.id,group.cards.length]));
 useKeepPlace({view:catalogView,localities:selectedLocalities,filters:chosenFilters as Record<string,any>,draft:filterDraft},
  Boolean(report)&&!loadingSaved&&(catalogView==='registry'||(wholeRegistry&&candidateCatalog!=null)));
 function startOver(){
  setCatalogView('registry');setSelectedLocalities(LOCALITIES.map(([id])=>id));setLocalityPickerOpen(false);setFiltersOpen(false);
  setFilterDraft(EMPTY_DRAFT);setActiveFilters({});
  setProcessingReport(null);setExternalCandidates([]);setError('');window.scrollTo(0,0);
 }
 return <div style={{background:'#fff',minHeight:'100dvh'}}>
 <TopBar currentLabel="ImmoGR" onNew={startOver} newTitle="Start over: all localities, no filters"/>
 <main className="own-colors" data-testid="immogr-root" style={{maxWidth:1180,margin:'0 auto',background:'#fff',color:'#202124',padding:'16px',fontFamily:'system-ui,sans-serif',fontSize:14,lineHeight:1.5,zoom:textSize.scale}}>
  <style>{'.immogr-toc-list{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;row-gap:2px}.immogr-toc-list a,.immogr-toc-list a:visited{color:#0000ee;text-decoration:underline;white-space:nowrap}.immogr-toc-list a:hover{text-decoration:none}.immogr-toc-list a:not(:last-child)::after{content:\',\';color:#202124}a,a:visited{color:#0000ee}.immogr-card{color:#000}.immogr-card strong{color:#188038}.immogr-card .immogr-missing{color:#d93025}.immogr-card summary{color:#0000ee;cursor:pointer;text-decoration:underline}.immogr-card-list{display:grid;grid-template-columns:minmax(0,760px);gap:12px;align-items:start}'}</style>
  <section data-testid="immogr-search" style={{position:'sticky',top:'var(--top-bar-height, 0px)',zIndex:10,display:'flex',flexWrap:'nowrap',width:'100%',minWidth:0,boxSizing:'border-box',gap:8,marginBottom:12,padding:'8px 0',background:'#fff',borderBottom:'1px solid #d8e0e8'}}>
   <button type="button" data-testid="immogr-locality-select" aria-label="Show cards" aria-expanded={localityPickerOpen} onClick={()=>setLocalityPickerOpen(value=>!value)} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',borderRadius:9,border:'1px solid #52708e',background:'#14283e',color:'#eef4ff',fontWeight:700,cursor:'pointer',textAlign:'left'}}>Show cards · {selectedLocalities.length}/45 <span aria-hidden="true" style={{float:'right'}}>▾</span></button>
   {selectedLocalityId&&catalogView==='registry' ? <>
    <button type="button" data-testid="immogr-source-first-search" title="Read the saved canonical archive only; no internet search or data writes." onClick={()=>void runLocalSearch()} disabled={busy} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'6px 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',border:0,borderRadius:9,background:busy?'#526b83':'#267db8',color:'white',fontWeight:750,cursor:busy?'wait':'pointer'}}>{busy?'Working…':'Local search'}</button>
    <button type="button" data-testid="immogr-external-search" title="Search the public web for unverified listing candidates; candidates are not imported automatically." onClick={()=>void runExternalSearch()} disabled={busy} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'6px 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',border:0,borderRadius:9,background:busy?'#526b83':'#176b55',color:'white',fontWeight:750,cursor:busy?'wait':'pointer'}}>External search</button>
   </> : <button type="button" data-testid="immogr-filter-settings" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(value=>!value)} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',border:'1px solid #52708e',borderRadius:9,background:'#14283e',color:'#eef4ff',fontWeight:700,cursor:'pointer'}}>⚙ Settings{Object.values(activeFilters).some(value=>value!=null)?' · active':''}</button>}
   <button type="button" data-testid="immogr-save-html" onClick={saveCurrentViewAsHtml} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',border:'1px solid #52708e',borderRadius:9,background:'#14283e',color:'#eef4ff',fontWeight:700,cursor:'pointer'}}>↓ Save</button>
   {catalogView==='candidates'?<button type="button" data-testid="immogr-back-to-registry" onClick={()=>{setCatalogView('registry');window.scrollTo(0,0);}} title="Back to the property registry." style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',border:'1px solid #52708e',borderRadius:9,background:'#14283e',color:'#eef4ff',fontWeight:750,cursor:'pointer'}}>← Registry</button>:
   <button type="button" data-testid="immogr-candidates-catalog" onClick={()=>void openCandidateCatalog()} disabled={candidateCatalogLoading} title="Open every saved discovery candidate, including unverified and inactive records; nothing is imported into the canonical registry." style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',border:'1px solid #52708e',borderRadius:9,background:candidateCatalogLoading?'#526b83':'#14283e',color:'#eef4ff',fontWeight:750,cursor:candidateCatalogLoading?'wait':'pointer'}}>Candidates{candidateCatalogLoading?'…':''}</button>}
   {owner&&<NextBatch key={catalogView} onStatus={setBatchStatus} style={{flex:'1 1 0',minWidth:0,boxSizing:'border-box',padding:'0 5px',fontSize:'clamp(10px, 2.8vw, 14px)',whiteSpace:'normal',overflowWrap:'anywhere',borderRadius:9,fontWeight:700}}/>}
  </section>
  {batchStatus&&<p role="status" data-testid="immogr-next-batch-status" style={{margin:'0 0 14px',fontWeight:700}}>{batchStatus}</p>}
  {report?.savedPagesUnavailable&&<p role="alert" data-testid="immogr-saved-pages-unavailable" style={{margin:'0 0 14px',padding:14,border:'2px solid #c5221f',borderRadius:10,background:'#fdecea',color:'#8c1d18'}}>Saved pages could not be read just now, so some cards look unfilled and show a red banner again. Nothing is lost; there is no need to save them again.</p>}
  {staleSince&&<div role="alert" data-testid="immogr-registry-stale" style={{margin:'0 0 14px',padding:14,border:'2px solid #c5221f',borderRadius:10,background:'#fdecea',color:'#8c1d18'}}>
   <strong style={{fontSize:17}}>The registry is out of date — last updated {new Date(staleSince).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</strong>
   <div style={{marginTop:4,fontSize:14}}>The site cannot read the private data, so the cards below may be old. Check the access token of the Worker.</div>
  </div>}
  {localityPickerOpen&&<div role="dialog" aria-modal="true" aria-label="Show cards by locality" data-testid="immogr-locality-picker" style={{position:'fixed',inset:0,zIndex:1000,background:'rgba(8,20,34,.58)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
   <section style={{width:'min(100%,520px)',maxHeight:'90vh',overflowY:'auto',background:'#fff',color:'#17212b',borderRadius:14,padding:20,boxShadow:'0 18px 60px rgba(0,0,0,.28)'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginBottom:12}}><h2 style={{fontSize:20,margin:0}}>Show cards</h2><button type="button" aria-label="Close locality selection" onClick={()=>setLocalityPickerOpen(false)} style={{border:0,background:'transparent',fontSize:24,cursor:'pointer',color:'#405264'}}>×</button></div>
    <div style={{display:'flex',gap:10,flexWrap:'nowrap',marginBottom:12}}><button type="button" data-testid="immogr-locality-select-all" onClick={()=>setSelectedLocalities(LOCALITIES.map(([id])=>id))} style={{border:'1px solid #aebbc7',borderRadius:8,padding:'7px 12px',background:'#fff',color:'#263747',cursor:'pointer'}}>Select all</button><button type="button" data-testid="immogr-locality-clear-all" onClick={()=>setSelectedLocalities([])} style={{border:'1px solid #aebbc7',borderRadius:8,padding:'7px 12px',background:'#fff',color:'#263747',cursor:'pointer'}}>Clear all</button><span role="status" style={{alignSelf:'center',color:'#526273'}}>{selectedLocalities.length} of 45 selected</span></div>
    <fieldset style={{border:0,padding:0,margin:0,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:8}}>
     <legend style={{fontWeight:700,marginBottom:8}}>Choose any number of localities</legend>
     {SORTED_LOCALITIES.map(([id,name])=><label key={id} style={{display:'flex',alignItems:'center',gap:9,padding:'7px 9px',border:'1px solid #e0e6ec',borderRadius:8,cursor:'pointer'}}><input type="checkbox" data-testid="immogr-locality-checkbox" checked={selectedLocalities.includes(id)} onChange={event=>setSelectedLocalities(current=>event.target.checked?[...current,id]:current.filter(value=>value!==id))} style={{width:18,height:18,accentColor:'#14283e'}}/><span>{name}</span></label>)}
    </fieldset>
    <div style={{display:'flex',justifyContent:'flex-end',marginTop:16}}><button type="button" data-testid="immogr-locality-apply" onClick={()=>setLocalityPickerOpen(false)} style={{minHeight:42,minWidth:110,padding:'8px 18px',border:0,borderRadius:8,background:'#14283e',color:'#eef4ff',fontWeight:750,cursor:'pointer'}}>Done</button></div>
   </section>
  </div>}
  {filtersOpen&&<div role="dialog" aria-modal="true" aria-label="Filter settings" data-testid="immogr-filter-dialog" style={{position:'fixed',inset:0,zIndex:1000,background:'rgba(8,20,34,.58)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
   <form onSubmit={event=>{event.preventDefault();applyDraft();}} noValidate style={{width:'min(100%,460px)',maxHeight:'90vh',overflowY:'auto',background:'#fff',color:'#17212b',borderRadius:14,padding:20,boxShadow:'0 18px 60px rgba(0,0,0,.28)'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginBottom:14}}><h2 style={{fontSize:20,margin:0}}>Filter settings</h2><button type="button" aria-label="Close filters" onClick={applyDraft} style={{border:0,background:'transparent',fontSize:24,cursor:'pointer',color:'#405264'}}>×</button></div>
    <fieldset style={{border:0,padding:0,margin:'0 0 16px'}}><legend style={{fontWeight:700,marginBottom:8}}>Number of rooms</legend><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
     <label style={{display:'grid',gap:5}}>Rooms from<input aria-label="Minimum number of rooms" data-testid="immogr-filter-min-rooms" type="number" min="0" step="0.5" inputMode="decimal" placeholder="No minimum" value={filterDraft.minRooms} onChange={event=>setFilterDraft(value=>({...value,minRooms:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
     <label style={{display:'grid',gap:5}}>Rooms to<input aria-label="Maximum number of rooms" data-testid="immogr-filter-max-rooms" type="number" min="0" step="0.5" inputMode="decimal" placeholder="No maximum" value={filterDraft.maxRooms} onChange={event=>setFilterDraft(value=>({...value,maxRooms:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
    </div></fieldset>
    <fieldset style={{border:0,padding:0,margin:'0 0 16px'}}><legend style={{fontWeight:700,marginBottom:8}}>Price (CHF)</legend><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
     <label style={{display:'grid',gap:5}}>CHF from<input aria-label="Minimum price" data-testid="immogr-filter-min-price" type="number" min="0" step="100" inputMode="numeric" placeholder="No minimum" value={filterDraft.minPrice} onChange={event=>setFilterDraft(value=>({...value,minPrice:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
     <label style={{display:'grid',gap:5}}>CHF to<input aria-label="Maximum price" data-testid="immogr-filter-max-price" type="number" min="0" step="100" inputMode="numeric" placeholder="No maximum" value={filterDraft.maxPrice} onChange={event=>setFilterDraft(value=>({...value,maxPrice:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
    </div></fieldset>
    <fieldset style={{border:0,padding:0,margin:'0 0 18px'}}><legend style={{fontWeight:700,marginBottom:8}}>Area (m²)</legend><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
     <label style={{display:'grid',gap:5}}>m² from<input aria-label="Minimum area" data-testid="immogr-filter-min-area" type="number" min="0" step="5" inputMode="decimal" placeholder="No minimum" value={filterDraft.minArea} onChange={event=>setFilterDraft(value=>({...value,minArea:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
     <label style={{display:'grid',gap:5}}>m² to<input aria-label="Maximum area" data-testid="immogr-filter-max-area" type="number" min="0" step="5" inputMode="decimal" placeholder="No maximum" value={filterDraft.maxArea} onChange={event=>setFilterDraft(value=>({...value,maxArea:event.target.value}))} style={{minWidth:0,minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8}}/></label>
    </div></fieldset>
    <label style={{display:'grid',gap:5,margin:'0 0 14px',fontWeight:700}}>Show cards added
     <select aria-label="Show cards added" data-testid="immogr-filter-added" value={filterDraft.addedWithinDays??(catalogView==='registry'?String(DEFAULT_PERIOD_DAYS):'')} onChange={event=>setFilterDraft(value=>({...value,addedWithinDays:event.target.value}))} style={{minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8,background:'#fff',color:'#17212b',fontWeight:400}}>
      <option value="">All</option><option value="365">In the last year</option><option value="31">In the last month</option><option value="7">In the last week</option><option value="1">In the last 24 hours</option>
     </select>
    </label>
    <label style={{display:'flex',alignItems:'center',gap:10,margin:'0 0 18px',fontWeight:700}}><input type="checkbox" data-testid="immogr-filter-needs-update" checked={filterDraft.needsUpdateOnly} onChange={event=>setFilterDraft(value=>({...value,needsUpdateOnly:event.target.checked}))} style={{width:20,height:20}}/>Only cards that need updating (red banner)</label>
    <label style={{display:'grid',gap:5,margin:'0 0 18px',fontWeight:700}}>Text size
     <select aria-label="Text size" data-testid="immogr-text-size" value={textSize.choice} onChange={event=>textSize.choose(event.target.value)} style={{minHeight:42,padding:'8px 10px',border:'1px solid #bdc8d2',borderRadius:8,background:'#fff',color:'#17212b',fontWeight:400}}>
      <option value="">Automatic</option>{TEXT_SIZES.map(size=><option key={size} value={String(size)}>{Math.round(size*100)}%</option>)}
     </select>
    </label>
    <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
     <button type="button" onClick={()=>{setFilterDraft(EMPTY_DRAFT);setActiveFilters({});setFiltersOpen(false);}} style={{minHeight:42,padding:'8px 14px',border:'1px solid #aebbc7',borderRadius:8,background:'#fff',color:'#263747',fontWeight:650,cursor:'pointer'}}>Reset filters</button>
     <button type="submit" data-testid="immogr-filter-apply" style={{minHeight:42,minWidth:110,padding:'8px 18px',border:0,borderRadius:8,background:'#267db8',color:'#fff',fontWeight:750,cursor:'pointer'}}>Apply filters</button>
    </div>
   </form>
  </div>}
  {processingReport&&<p role="status" data-testid="immogr-processing-result" style={{padding:10,marginBottom:12,borderRadius:8,background:'#17334a',color:'#d9edff'}}>
   {processingReport.mode==='local'?'Local archive refreshed. '+Number(processingReport.cardsFound||0)+' saved canonical cards found for the selected locality. This mode does not process source documents or access the public web.':processingReport.status==='waiting'?'External search is busy; waiting for the current run…':processingReport.newLeads!=null?'External discovery checked '+Number(processingReport.queries||0)+' locality search(es), found '+Number(processingReport.resultsCount||0)+' listing candidates, staged '+Number(processingReport.newLeads||0)+' new and refreshed '+Number(processingReport.updatedLeads||0)+' existing leads. Candidates remain unverified and are not imported into the canonical registry.':'External source collection: discovered '+Number(processingReport.sourceCollection?.discovery?.leadsAdded||0)+', captured documents '+Number(processingReport.sourceCollection?.captured||0)+', processed documents '+Number(processingReport.byLocality?.[selectedLocalityId||'']?.documents||0)+', candidates '+Number(processingReport.byLocality?.[selectedLocalityId||'']?.candidates||0)+', new cards '+Number(processingReport.byLocality?.[selectedLocalityId||'']?.newCards||0)+', enriched cards '+Number(processingReport.byLocality?.[selectedLocalityId||'']?.updatedCards||0)+'.'}{processingReport.status==='idle'?' No new cards found.':''}
  </p>}
  {report?.collection&&<p role="status" data-testid="immogr-auto-discovery-status" style={{padding:10,marginBottom:12,borderRadius:8,background:'#edf6ff',border:'1px solid #c8dced',color:'#17334a'}}>
   Automatic discovery: <strong>{report.collection.status}</strong> · {Number(report.collection.totalLeads||0)} discovery leads · {report.collection.cadence||'scheduled'}.
   {report.collection.lastCompletedAt?' Last run: '+new Date(report.collection.lastCompletedAt).toLocaleString():''}
   {report.collection.lastError?' · Last issue: '+report.collection.lastError:''}
   <span> · Discovery candidates are unverified until their original listing pages are checked.</span>
  </p>}
  {error&&<div role="alert" style={{padding:10,marginBottom:12,borderRadius:8,background:'#38271f',border:'1px solid #79523c',color:'#ffd0bd'}}>{error}</div>}
  {owner&&<HelperSetup/>}
  {catalogView==='registry'&&externalCandidates.length>0&&<section data-testid="immogr-external-candidates" style={{margin:'0 0 18px',padding:12,border:'1px solid #d2b47a',borderRadius:10,background:'#fff9eb'}}>
    <h2 style={{fontSize:18,margin:'0 0 6px'}}>External search candidates · {externalCandidates.length}</h2>
    <p style={{margin:'0 0 12px',fontSize:13,color:'#654d22'}}>Unverified public-web leads. Check the original listing, property identity, address, availability and terms manually. These candidates are not part of the canonical archive.</p>
    <div className="immogr-card-list">{externalCandidates.map(card=><PropertyCard key={card.id} card={card}/>)}</div>
   </section>}
  {filterNotes.length>0&&<p data-testid="immogr-active-filters" role="status" style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:10,margin:'0 0 12px',padding:'8px 12px',border:'1px solid #c98a12',borderRadius:8,background:'#fff6dd',color:'#17212b',fontWeight:700}}>Filter on: {filterNotes.join(' · ')} — {catalogView==='candidates'?filteredCandidates.length:allFilteredCards.length} cards<button type="button" onClick={()=>{setFilterDraft(value=>({...EMPTY_DRAFT,addedWithinDays:value.addedWithinDays}));setActiveFilters(value=>({addedWithinDays:value.addedWithinDays}));}} style={{minHeight:34,padding:'4px 12px',border:'1px solid #aebbc7',borderRadius:8,background:'#fff',color:'#263747',fontWeight:650,cursor:'pointer'}}>Show all</button></p>}
  {catalogView==='registry'&&<><nav data-testid="immogr-locality-toc" aria-label="Locality index" style={{background:'#fff',border:'1px solid #d6dce3',borderRadius:10,padding:12,marginBottom:20}}>
   <h2 style={{fontSize:18,margin:'0 0 10px'}}>Locality index</h2>
   <div className="immogr-toc-list">
    <a href="#immogr-property-cards" onClick={event=>{if(selectedLocalities.length!==45){event.preventDefault();setSelectedLocalities(LOCALITIES.map(([id])=>id));}}}>All-{allFilteredCards.length}</a>
    {SORTED_LOCALITIES.filter(([id])=>localityCounts.get(id)).map(([id,name])=><a key={id} href={'#locality-'+id} onClick={event=>{if(!selectedLocalities.includes(id)){event.preventDefault();setSelectedLocalities([id]);}}}>{name}-{localityCounts.get(id)||0}</a>)}
   </div>
  </nav>
  <div role="group" aria-label="Period" data-testid="immogr-period-buttons" style={{display:'flex',gap:6,maxWidth:760,margin:'-12px 0 14px'}}>
   {PERIOD_BUTTONS.map(([label,days])=>{const on=(registryDays||null)===days;return <button key={label} type="button" aria-pressed={on} onClick={()=>choosePeriod(days)} style={{flex:'1 1 0',minWidth:0,height:30,padding:'0 4px',border:'1px solid #14283e',borderRadius:6,background:on?'#14283e':'#fff',color:on?'#eef4ff':'#14283e',fontSize:13,fontWeight:700,whiteSpace:'nowrap',cursor:'pointer'}}>{label}</button>;})}
  </div>
  <section id="immogr-property-cards" aria-label="Property cards" aria-live="polite">
   {!covers(report)&&!loadingSaved&&!error&&<p role="status">Loading the registry…</p>}
   {registryDays>0&&<p data-testid="immogr-period-note" style={{margin:'0 0 12px',color:'#65717d'}}>Showing cards found in the last {registryDays===1?'24 hours':registryDays===7?'week':registryDays===31?'month':'year'}. Press “All” above to see the whole registry.</p>}
   {loadingSaved&&filteredCards.length===0&&<p role="status" data-testid="immogr-saved-cards-loading">Loading previously saved cards…</p>}
   {!loadingSaved&&!error&&filteredCards.length===0&&<p data-testid="immogr-empty-archive">{registryDays>0&&allCards.length===0?'Nothing was found in this period.':Object.values(activeFilters).some(value=>value!=null)?'No properties match the selected filters. Open “Settings” to adjust them.':selectedLocalities.length===0?'Select at least one locality using “Show cards”.':selectedLocalities.length===45?'No saved cards are available in the 45 locality archives yet.':'No saved cards are available for the selected localities yet.'}</p>}
   {filteredCards.length>0&&sections.map(section=><section key={section.id} id={'locality-'+section.id} data-testid="immogr-locality-section" style={{scrollMarginTop:12,marginBottom:26}}>
    <h2 style={{fontSize:21,borderBottom:'2px solid #d8e0e7',paddingBottom:6,margin:'0 0 10px'}}>{section.name} <span style={{fontSize:14,fontWeight:400,color:'#65717d'}}>({section.cards.length})</span></h2>
    <div className="immogr-card-list" data-testid="immogr-candidate-cards">
     {section.cards.map(card=><PropertyCard key={card.id} card={card}/>)}
    </div>
   </section>)}
  </section></>}
  {catalogView==='candidates'&&<section data-testid="immogr-candidate-catalog" aria-label="All discovery candidates">
   <h2 style={{fontSize:21,margin:'4px 0 8px'}}>Candidates <span style={{fontSize:14,fontWeight:400,color:'#65717d'}}>({filteredCandidates.length} of {openCandidates.length}{bareCandidates.length?', '+bareCandidates.length+' more to open by hand':''})</span></h2>
   <p style={{margin:'0 0 10px',color:'#526273'}}>Rentals and records of unknown kind, not yet in the registry.</p>
   {(candidateCatalogLoading||(!wholeRegistry&&!error))&&<p role="status">Loading all candidates…</p>}
   {!candidateCatalogLoading&&candidateCatalog&&candidateCatalog.length===0&&<p data-testid="immogr-candidate-catalog-empty">No discovery candidates have been recorded.</p>}
   {wholeRegistry&&candidateCatalog&&candidateCatalog.length>0&&matchedCandidates.length===0&&<p data-testid="immogr-candidate-filter-empty">No candidates match the selected filters. Open “Settings” to adjust them.</p>}
   {filteredCandidates.length>0&&<nav data-testid="immogr-candidate-locality-toc" aria-label="Locality index" style={{background:'#fff',border:'1px solid #d6dce3',borderRadius:10,padding:12,marginBottom:20}}>
    <h2 style={{fontSize:18,margin:'0 0 10px'}}>Locality index</h2>
    <div className="immogr-toc-list">
     <a href="#immogr-candidate-groups">All-{filteredCandidates.length}</a>
     {SORTED_LOCALITIES.filter(([id])=>candidateCounts.get(id)).map(([id,name])=><a key={id} href={'#candidate-locality-'+id}>{name}-{candidateCounts.get(id)||0}</a>)}
     {candidateCounts.has('unknown')&&<a href="#candidate-locality-unknown">Unknown-{candidateCounts.get('unknown')}</a>}
    </div>
   </nav>}
   <div id="immogr-candidate-groups">
   {candidateGroups.map(group=><section key={group.id} id={'candidate-locality-'+group.id} data-testid="immogr-candidate-locality-section" style={{marginBottom:26,scrollMarginTop:12}}>
    <h3 style={{fontSize:19,borderBottom:'2px solid #d8e0e7',paddingBottom:6,margin:'0 0 10px'}}>{group.name} <span style={{fontSize:13,fontWeight:400,color:'#65717d'}}>({group.cards.length})</span></h3>
    <div className="immogr-card-list" data-testid="immogr-candidate-cards">{group.cards.map(card=><PropertyCard key={card.id} card={card}/>)}</div>
   </section>)}
   </div>
   {bareCandidates.length>0&&<section data-testid="immogr-to-open" style={{marginBottom:26}}>
    <h3 style={{fontSize:19,borderBottom:'2px solid #d8e0e7',paddingBottom:6,margin:'0 0 6px'}}>To open by hand <span style={{fontSize:13,fontWeight:400,color:'#65717d'}}>({bareCandidates.length})</span></h3>
    <p style={{margin:'0 0 10px',color:'#526273'}}>Too little is known to show a card. Open the page and it is saved and becomes one.</p>
    {bareCandidates.map(card=><div key={card.id} data-testid="immogr-to-open-item" style={{maxWidth:760,padding:'6px 0',borderBottom:'1px solid #e0e6ec',overflowWrap:'anywhere'}}>
     <p style={{margin:'0 0 4px'}}>{LOCALITIES.find(item=>item[0]===card.localityId)?.[1]||card.locality} · {toEnglishDeep(toPropertyDisplayModel(card)).title}</p>
     <CaptureBanner cardId={card.id} url={captureStateOf(card,toEnglishDeep(toPropertyDisplayModel(card))).captureUrl}/>
    </div>)}
   </section>}
  </section>}
 </main>
 </div>;
}
