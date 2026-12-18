import { mkdir, readFile, readdir, rename, writeFile, unlink, rm } from 'node:fs/promises';
import path from 'node:path';

export type ImmoGRRunSnapshot = {
 schemaVersion:1; runId:string; localityId:string; localityName:string; buildCommit:string|null;
 startedAt:string; completedAt:string;
 request:{concurrency:number;timeoutMs:number;maxPages:number;seedCount:number};
 seeds:Array<{label:string;url:string;sourceId:string;format:'html'|'pdf'}>;
 discoverySearches?:Array<{sourceId:string;label:string;query:string;status:string;provider?:string;reason?:string;chain?:Array<{provider:string;outcome:string;detail?:string;latencyMs?:number}>;sources:Array<{title:string;url:string;snippet?:string}>}>;
 summary:Record<string,number>; cards:unknown[]; observations:unknown[];
 propertyCandidates?:unknown[]; publicContactCandidates?:unknown[];
 benchmarkComparison?:unknown;
 flags:{qualificationApplied:boolean;legacySearchInvoked:false;benchmarkTargetsUsedForSearch:false};
};

export const IMMOGR_ARCHIVE_POLICY = Object.freeze({
 retainRuns:10,
 maxPagesPerRun:160,
 maxCardsPerRun:160,
 maxObservationsPerRun:160,
 maxDiagnosticLogBytes:128*1024,
 maxArchiveJsonBytes:2*1024*1024,
 maxCardExcerptChars:520,
 maxCardSourceUrls:20,
});
const RETAIN_RUNS=IMMOGR_ARCHIVE_POLICY.retainRuns;
function dataDir(){return path.resolve(process.env.IMMOGR_DATA_DIR||path.join(process.cwd(),'data','immogr'));}
async function atomicWrite(file:string,data:string){const tmp=file+'.tmp-'+process.pid+'-'+Date.now();await writeFile(tmp,data,{encoding:'utf8',mode:0o600});await rename(tmp,file);}
function boundedString(value:unknown,max:number){return String(value??'').slice(0,max);}
function compactCard(value:any){
 if(!value||typeof value!=='object')return value;
 return {
  id:boundedString(value.id,2048),title:boundedString(value.title,300),url:boundedString(value.url,2048),
  host:boundedString(value.host,255),locality:value.locality==null?null:boundedString(value.locality,120),
  priceText:value.priceText==null?null:boundedString(value.priceText,160),
  priceAmount:Number.isFinite(value.priceAmount)?value.priceAmount:null,
  currency:value.currency==null?null:boundedString(value.currency,8),
  pricePeriod:value.pricePeriod==null?null:boundedString(value.pricePeriod,24),
  rooms:Number.isFinite(value.rooms)?value.rooms:null,
  excerpt:boundedString(value.excerpt,IMMOGR_ARCHIVE_POLICY.maxCardExcerptChars),
  sourceId:boundedString(value.sourceId,120),httpStatus:Number.isFinite(value.httpStatus)?value.httpStatus:0,
  fetchedAt:boundedString(value.fetchedAt,40),
  sourceUrls:[...new Set((Array.isArray(value.sourceUrls)?value.sourceUrls:[]).filter((v:any)=>typeof v==='string').map((v:string)=>v.slice(0,2048)))].slice(-IMMOGR_ARCHIVE_POLICY.maxCardSourceUrls),
  qualification:value.qualification==='evidence_qualified'?'evidence_qualified':undefined,
  evidenceType:['live_detail','historical_catalogue_entry'].includes(value.evidenceType)?value.evidenceType:undefined
 };
}
function compactUnknown(value:any,depth=0):any{
 if(value==null||typeof value==='boolean'||typeof value==='number')return value;
 if(typeof value==='string')return value.slice(0,1000);
 if(depth>=8)return undefined;
 if(Array.isArray(value))return value.slice(0,100).map(item=>compactUnknown(item,depth+1)).filter(item=>item!==undefined);
 if(typeof value==='object'){
  const output:any={};let count=0;
  for(const [key,item] of Object.entries(value)){
   if(/^(?:pageText|html|rawHtml|rawBytes|body|responseBody|fullText|content|buffer|bytes)$/i.test(key))continue;
   if(++count>40)break;
   const clean=compactUnknown(item,depth+1);if(clean!==undefined)output[key]=clean;
  }
  return output;
 }
 return undefined;
}
function compactObservation(value:any){
 if(!value||typeof value!=='object')return null;
 // Explicit allowlist: fetched page text, HTML, PDF bytes and unknown payload fields can never enter an archive.
 return {
  requestedUrl:boundedString(value.requestedUrl,2048),
  ...(value.finalUrl?{finalUrl:boundedString(value.finalUrl,2048)}:{}),
  sourceId:boundedString(value.sourceId,120),label:boundedString(value.label,240),
  status:['retrieved','failed','unsupported'].includes(value.status)?value.status:'unknown',
  ...(value.reason?{reason:boundedString(value.reason,240)}:{}),
  ...(Number.isFinite(value.httpStatus)?{httpStatus:value.httpStatus}:{}),
  ...(value.pageTitle?{pageTitle:boundedString(value.pageTitle,240)}:{}),
  ...(Number.isFinite(value.textLength)?{textLength:value.textLength}:{}),
  ...(Number.isFinite(value.discoveredDetailUrls)?{discoveredDetailUrls:value.discoveredDetailUrls}:{}),
  ...(typeof value.cardCreated==='boolean'?{cardCreated:value.cardCreated}:{}),
  ...(value.observedAt?{observedAt:boundedString(value.observedAt,40)}:{}),
  ...(Number.isFinite(value.documentPageCount)?{documentPageCount:value.documentPageCount}:{}),
  ...(Number.isFinite(value.extractedEntryCount)?{extractedEntryCount:value.extractedEntryCount}:{}),
  ...(value.coverageStatus?{coverageStatus:boundedString(value.coverageStatus,40)}:{})
 };
}
function compactSnapshot(input:ImmoGRRunSnapshot):ImmoGRRunSnapshot{
 const sourceRequest:any=input.request||{};
 const snapshot:any={
  schemaVersion:1,
  runId:boundedString(input.runId,80),
  localityId:boundedString(input.localityId,120),
  localityName:boundedString(input.localityName,160),
  buildCommit:input.buildCommit==null?null:boundedString(input.buildCommit,80),
  startedAt:boundedString(input.startedAt,40),
  completedAt:boundedString(input.completedAt,40),
  request:{
   concurrency:Number.isFinite(sourceRequest.concurrency)?Math.max(1,Math.min(8,sourceRequest.concurrency)):1,
   timeoutMs:Number.isFinite(sourceRequest.timeoutMs)?Math.max(4000,Math.min(20000,sourceRequest.timeoutMs)):14000,
   maxPages:Number.isFinite(sourceRequest.maxPages)?Math.max(1,Math.min(IMMOGR_ARCHIVE_POLICY.maxPagesPerRun,sourceRequest.maxPages)):IMMOGR_ARCHIVE_POLICY.maxPagesPerRun,
   seedCount:Number.isFinite(sourceRequest.seedCount)?Math.max(0,Math.min(100,sourceRequest.seedCount)):0
  },
  seeds:(Array.isArray(input.seeds)?input.seeds:[]).slice(0,100).map(seed=>({label:boundedString(seed.label,240),url:boundedString(seed.url,2048),sourceId:boundedString(seed.sourceId,120),format:seed.format==='pdf'?'pdf' as const:'html' as const})),
  discoverySearches:(Array.isArray((input as any).discoverySearches)?(input as any).discoverySearches:[]).slice(0,100).map((item:any)=>({
   sourceId:boundedString(item.sourceId,120),label:boundedString(item.label,240),query:boundedString(item.query,900),status:boundedString(item.status,40),
   ...(item.provider?{provider:boundedString(item.provider,40)}:{}),...(item.reason?{reason:boundedString(item.reason,160)}:{}),
   chain:(Array.isArray(item.chain)?item.chain:[]).slice(0,12).map((attempt:any)=>({provider:boundedString(attempt.provider,40),outcome:boundedString(attempt.outcome,40),...(attempt.detail?{detail:boundedString(attempt.detail,120)}:{}),...(Number.isFinite(attempt.latencyMs)?{latencyMs:Math.max(0,attempt.latencyMs)}:{})})),
   sources:(Array.isArray(item.sources)?item.sources:[]).slice(0,8).map((source:any)=>({title:boundedString(source.title,180),url:boundedString(source.url,2048),...(source.snippet?{snippet:boundedString(source.snippet,300)}:{})}))
  })),
  summary:Object.fromEntries(Object.entries(input.summary||{}).filter(([key,value])=>typeof key==='string'&&Number.isFinite(value)).slice(0,80).map(([key,value])=>[boundedString(key,80),value])),
  cards:(Array.isArray(input.cards)?input.cards:[]).slice(0,IMMOGR_ARCHIVE_POLICY.maxCardsPerRun).map(compactCard),
  observations:(Array.isArray(input.observations)?input.observations:[]).slice(-IMMOGR_ARCHIVE_POLICY.maxObservationsPerRun).map(compactObservation).filter(Boolean),
  flags:{qualificationApplied:false as const,legacySearchInvoked:false as const,benchmarkTargetsUsedForSearch:false as const}
 };
 if(Array.isArray(input.propertyCandidates))snapshot.propertyCandidates=input.propertyCandidates.slice(0,IMMOGR_ARCHIVE_POLICY.maxCardsPerRun).map(item=>compactUnknown(item)).filter(item=>item!==undefined);
 if(Array.isArray(input.publicContactCandidates))snapshot.publicContactCandidates=input.publicContactCandidates.slice(0,IMMOGR_ARCHIVE_POLICY.maxCardsPerRun*4).map(item=>compactUnknown(item)).filter(item=>item!==undefined);
 if(input.benchmarkComparison!==undefined)snapshot.benchmarkComparison=compactUnknown(input.benchmarkComparison);
 const jsonBytes=()=>Buffer.byteLength(JSON.stringify(snapshot));
 while(jsonBytes()>IMMOGR_ARCHIVE_POLICY.maxArchiveJsonBytes){
  if(Array.isArray(snapshot.publicContactCandidates)&&snapshot.publicContactCandidates.length>0)snapshot.publicContactCandidates=snapshot.publicContactCandidates.slice(0,Math.floor(snapshot.publicContactCandidates.length/2));
  else if(Array.isArray(snapshot.propertyCandidates)&&snapshot.propertyCandidates.length>0)snapshot.propertyCandidates=snapshot.propertyCandidates.slice(0,Math.floor(snapshot.propertyCandidates.length/2));
  else if(snapshot.observations.length>10)snapshot.observations=snapshot.observations.slice(0,Math.floor(snapshot.observations.length/2));
  else if(snapshot.cards.length>10)snapshot.cards=snapshot.cards.slice(0,Math.floor(snapshot.cards.length/2));
  else throw new Error('ImmoGR archive metadata exceeds the hard 2 MiB archive limit');
 }
 return snapshot;
}
function diagnosticLog(snapshot:ImmoGRRunSnapshot){
 const header=['ImmoGR source-first search diagnostic log','Run: '+snapshot.runId,'Locality: '+snapshot.localityName+' ('+snapshot.localityId+')','Started: '+snapshot.startedAt,'Completed: '+snapshot.completedAt,'Commit: '+(snapshot.buildCommit||'unknown'),'Summary: '+JSON.stringify(snapshot.summary),'Cards: '+snapshot.cards.length,'Provider discovery queries: '+((snapshot as any).discoverySearches||[]).length,'','Provider discovery diagnostics:'];
 const discoveryLines=(Array.isArray((snapshot as any).discoverySearches)?(snapshot as any).discoverySearches:[]).map((item:any)=>JSON.stringify({sourceId:item.sourceId,label:item.label,query:item.query,status:item.status,provider:item.provider,reason:item.reason,chain:item.chain,sources:(item.sources||[]).map((source:any)=>({title:source.title,url:source.url}))}));
 const lines=[...header,...discoveryLines,'','URL diagnostics:'];let bytes=Buffer.byteLength(lines.join('\n')+'\n');let truncated=0;
 for(const item of snapshot.observations as any[]){
  const line=JSON.stringify({url:item.requestedUrl,finalUrl:item.finalUrl,sourceId:item.sourceId,label:item.label,status:item.status,reason:item.reason,httpStatus:item.httpStatus,pageTitle:item.pageTitle,textLength:item.textLength,discoveredDetailUrls:item.discoveredDetailUrls,cardCreated:item.cardCreated,observedAt:item.observedAt,documentPageCount:item.documentPageCount,extractedEntryCount:item.extractedEntryCount,coverageStatus:item.coverageStatus});
  const size=Buffer.byteLength(line+'\n');if(bytes+size>IMMOGR_ARCHIVE_POLICY.maxDiagnosticLogBytes){truncated++;continue;}lines.push(line);bytes+=size;
 }
 if(truncated)lines.push('Diagnostic URL entries omitted by '+IMMOGR_ARCHIVE_POLICY.maxDiagnosticLogBytes+' byte log limit: '+truncated);
 return lines.join('\n')+'\n';
}
function runFolderName(snapshot:ImmoGRRunSnapshot){const stamp=snapshot.completedAt.replace(/[-:]/g,'').split('.')[0];return stamp+'_'+snapshot.runId.replace(/[^a-zA-Z0-9_-]/g,'_');}
async function writeRunFolder(runDir:string,snapshot:ImmoGRRunSnapshot){
 const compact=compactSnapshot(snapshot),folder=path.join(runDir,runFolderName(compact)),stage=folder+'.tmp-'+process.pid+'-'+Date.now();
 await mkdir(stage,{recursive:false,mode:0o700});
 try{await atomicWrite(path.join(stage,'result.json'),JSON.stringify(compact,null,2)+'\n');await atomicWrite(path.join(stage,'diagnostic.log'),diagnosticLog(compact));await rm(folder,{recursive:true,force:true});await rename(stage,folder);}catch(error){await rm(stage,{recursive:true,force:true});throw error;}
 return folder;
}
export async function persistImmoGRRun(snapshot:ImmoGRRunSnapshot,root=dataDir()){
 const compact=compactSnapshot(snapshot),runDir=path.join(root,'runs');await mkdir(runDir,{recursive:true,mode:0o700});
 const folder=await writeRunFolder(runDir,compact);
 await rm(path.join(root,'state'),{recursive:true,force:true});
 for(const alias of ['latest-run.json','latest-run.log'])await rm(path.join(root,alias),{force:true});
 // Compact every retained pre-existing archive too, so the active data tree cannot keep old page bodies.
 const legacyEntries=await readdir(runDir,{withFileTypes:true});
 for(const entry of legacyEntries.filter(e=>e.isDirectory()&&!e.name.includes('.tmp-'))){
  if(path.resolve(path.join(runDir,entry.name))===path.resolve(folder))continue;
  const resultPath=path.join(runDir,entry.name,'result.json');
  try{const old=compactSnapshot(JSON.parse(await readFile(resultPath,'utf8')) as ImmoGRRunSnapshot);await atomicWrite(resultPath,JSON.stringify(old,null,2)+'\n');await atomicWrite(path.join(runDir,entry.name,'diagnostic.log'),diagnosticLog(old));}catch{await rm(path.join(runDir,entry.name),{recursive:true,force:true});}
 }
 // Migrate legacy flat JSON archives into the same result+diagnostic folder shape.
 for(const legacy of legacyEntries.filter(e=>e.isFile()&&/^[-\w]+\.json$/.test(e.name))){
  const legacyPath=path.join(runDir,legacy.name);
  try{const old=compactSnapshot(JSON.parse(await readFile(legacyPath,'utf8')) as ImmoGRRunSnapshot);if(old?.runId&&old?.completedAt){const oldFolder=path.join(runDir,runFolderName(old));await mkdir(oldFolder,{recursive:true,mode:0o700});await atomicWrite(path.join(oldFolder,'result.json'),JSON.stringify(old,null,2)+'\n');await atomicWrite(path.join(oldFolder,'diagnostic.log'),diagnosticLog(old));}await unlink(legacyPath);}catch{await rm(legacyPath,{force:true});}
 }
 const entries=await readdir(runDir,{withFileTypes:true}),dirs=entries.filter(e=>e.isDirectory()&&!e.name.includes('.tmp-')).map(e=>e.name).sort().reverse();
 for(const stale of dirs.slice(RETAIN_RUNS))await rm(path.join(runDir,stale),{recursive:true,force:true});
 return {archivePath:path.join(folder,'result.json'),logPath:path.join(folder,'diagnostic.log'),archiveDirectory:folder};
}
export type GitHubDiagnosticsResult={saved:boolean;commitSha?:string;branch?:string;paths?:string[];reason?:string;savedCardCount?:number;savedCardsAdded?:number;savedCardsUpdated?:number;savedCardsLimitReached?:boolean};
export const IMMOGR_GITHUB_DATA_BRANCH = 'main' as const;

export async function persistImmoGRRunToGitHub(snapshot:ImmoGRRunSnapshot,options:{token?:string;repository?:string;branch?:string;fetchImpl?:typeof fetch}={}):Promise<GitHubDiagnosticsResult>{
 const token=options.token??process.env.IMMOGR_GITHUB_TOKEN;
 if(!token)return {saved:false,reason:'IMMOGR_GITHUB_TOKEN is not configured'};
 const repository=options.repository||process.env.IMMOGR_GITHUB_REPOSITORY||'ecooorg/Mosaic-data';
 // Deliberately ignore legacy IMMOGR_GITHUB_BRANCH / options.branch: ImmoGR data is part of
 // the application repository and MUST only ever be committed to the deployment branch.
 const branch=IMMOGR_GITHUB_DATA_BRANCH;
 if(!/^[\w.-]+\/[\w.-]+$/.test(repository))return {saved:false,reason:'invalid repository configuration'};
 const fetchImpl=options.fetchImpl||fetch,api='https://api.github.com/repos/'+repository,headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 async function request(url:string,method='GET',body?:unknown){const response=await fetchImpl(url,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!response.ok){const text=(await response.text()).slice(0,300);throw new Error('GitHub API '+method+' '+response.status+': '+text);}return response.json() as Promise<any>;}
 const compact=compactSnapshot(snapshot),currentFolder=runFolderName(compact),basePath='data/immogr/runs',currentPath=basePath+'/'+currentFolder;
 try{
  // Read the current main head. Never create another ref and never fall back to a data branch.
  const ref=await request(api+'/git/ref/heads/main');
  const parentSha=String(ref?.object?.sha||'');
  if(!/^[0-9a-f]{40}$/i.test(parentSha))throw new Error('GitHub main ref returned an invalid commit SHA');
  const base=await request(api+'/git/commits/'+parentSha);
  const existing=await request(api+'/git/trees/'+base.tree.sha+'?recursive=1');
  if(existing.truncated)throw new Error('GitHub main tree is truncated; refusing an incomplete archive update');
  const treeItems=existing.tree||[];
  const archiveIds=new Set<string>();
  for(const item of treeItems){const match=String(item.path||'').match(/^data\/immogr\/runs\/([^/]+)\/result\.json$/);if(match)archiveIds.add(match[1]);}
  archiveIds.add(currentFolder);
  const keepIds=[...archiveIds].sort().reverse().slice(0,RETAIN_RUNS),keepSet=new Set(keepIds);
  const resultByFolder=new Map<string,any>();
  for(const folder of keepIds.filter(id=>id!==currentFolder)){
   const item=treeItems.find((entry:any)=>entry.path===basePath+'/'+folder+'/result.json');
   if(!item)continue;
   try{const blob=await request(api+'/git/blobs/'+item.sha),old=compactSnapshot(JSON.parse(Buffer.from(String(blob.content||''),'base64').toString('utf8')) as ImmoGRRunSnapshot);resultByFolder.set(folder,old);}catch{/* invalid old archive is omitted rather than copied forward */}
  }
  const writes:Array<{path:string;content:string}>=[
   {path:currentPath+'/result.json',content:JSON.stringify(compact,null,2)+'\n'},
   {path:currentPath+'/diagnostic.log',content:diagnosticLog(compact)},
   ...[...resultByFolder.entries()].flatMap(([folder,old])=>[{path:basePath+'/'+folder+'/result.json',content:JSON.stringify(old,null,2)+'\n'},{path:basePath+'/'+folder+'/diagnostic.log',content:diagnosticLog(old)}]),
  ];
  const blobs=await Promise.all(writes.map(file=>request(api+'/git/blobs','POST',{content:file.content,encoding:'utf-8'})));
  const treeEntries:any[]=writes.map((file,i)=>({path:file.path,mode:'100644',type:'blob',sha:blobs[i].sha}));
  // Prune only expired ImmoGR run folders; retain the legacy saved-card file untouched for one-time canonical migration.
  const expiredFolders=new Set<string>();
  for(const item of treeItems){
   const match=String(item.path||'').match(/^data\/immogr\/runs\/([^/]+)\//);
   if(match&&!keepSet.has(match[1]))expiredFolders.add(match[1]);
  }
  for(const item of treeItems){
   const match=String(item.path||'').match(/^data\/immogr\/runs\/([^/]+)\//);
   if(match&&expiredFolders.has(match[1]))treeEntries.push({path:item.path,mode:item.mode||'100644',type:item.type||'blob',sha:null});
  }
  const tree=await request(api+'/git/trees','POST',{base_tree:base.tree.sha,tree:treeEntries});
  const commit=await request(api+'/git/commits','POST',{message:'ImmoGR: save compact search archives on main',tree:tree.sha,parents:[parentSha]});
  // Non-force update: if main moved concurrently GitHub rejects this write instead of overwriting newer work.
  await request(api+'/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  return {saved:true,commitSha:commit.sha,branch,paths:writes.map(file=>file.path)};
 }catch(error){return {saved:false,reason:String((error as Error)?.message||error).slice(0,240)};}
}
export async function readLatestImmoGRRun(root=dataDir()):Promise<ImmoGRRunSnapshot|null>{
 try{const runDir=path.join(root,'runs'),entries=await readdir(runDir,{withFileTypes:true}),dirs=entries.filter(e=>e.isDirectory()&&!e.name.includes('.tmp-')).map(e=>e.name).sort().reverse();for(const dir of dirs){try{return JSON.parse(await readFile(path.join(runDir,dir,'result.json'),'utf8')) as ImmoGRRunSnapshot;}catch{/* skip incomplete archive */}}return null;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
}
/** Read the newest durable run from the ImmoGR data branch in the Mosaic repository. */
export async function readLatestImmoGRRunFromGitHub(options:{token?:string;repository?:string;branch?:string;fetchImpl?:typeof fetch}={}):Promise<ImmoGRRunSnapshot|null>{
 const token=options.token??process.env.IMMOGR_GITHUB_TOKEN;if(!token)return null;
 const repository=options.repository||process.env.IMMOGR_GITHUB_REPOSITORY||'ecooorg/Mosaic-data',branch=IMMOGR_GITHUB_DATA_BRANCH;
 const fetchImpl=options.fetchImpl||fetch,api='https://api.github.com/repos/'+repository,headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 try{const ref=await fetchImpl(api+'/git/ref/heads/'+encodeURIComponent(branch).replace(/%2F/g,'/'),{headers});if(!ref.ok)return null;const refData=await ref.json() as any;const commit=await fetchImpl(api+'/git/commits/'+refData.object.sha,{headers});if(!commit.ok)return null;const commitData=await commit.json() as any;const tree=await fetchImpl(api+'/git/trees/'+commitData.tree.sha+'?recursive=1',{headers});if(!tree.ok)return null;const treeData=await tree.json() as any;const candidates=(treeData.tree||[]).filter((item:any)=>/^data\/immogr\/runs\/[^/]+\/result\.json$/.test(String(item.path||''))).sort((a:any,b:any)=>String(b.path).localeCompare(String(a.path)));for(const item of candidates){const blob=await fetchImpl(api+'/git/blobs/'+item.sha,{headers});if(!blob.ok)continue;const data=await blob.json() as any;const encoded=String(data.content||'');if(encoded)return JSON.parse(Buffer.from(encoded,'base64').toString('utf8')) as ImmoGRRunSnapshot;}return null;}catch{return null;}
}
